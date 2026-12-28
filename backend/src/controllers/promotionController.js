import mongoose from 'mongoose';
import Promotion from '../models/Promotion.js';
import Accommodation from '../models/Accommodation.js';
import RentalRoom from '../models/RentalRoom.js';

const HOST_MAX_DISCOUNT_PERCENT = 40;

function isAdmin(req) {
  return String(req.user?.role || '').toUpperCase() === 'ADMIN';
}

function normalizeScopeIds(body = {}) {
  const toIds = (arr) =>
    Array.isArray(arr)
      ? arr.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];
  return {
    accommodationIds: toIds(body.accommodationIds),
    roomIds: toIds(body.roomIds),
    rentalRoomIds: toIds(body.rentalRoomIds),
  };
}

function normalizeDiscountInput(discountType, rawValue, isHostOwner) {
  const type = String(discountType || 'PERCENT').toUpperCase();
  const num = Math.max(0, Number(rawValue || 0));
  if (type === 'PERCENT' && isHostOwner) {
    return { type, value: Math.min(num, HOST_MAX_DISCOUNT_PERCENT) };
  }
  return { type, value: num };
}

async function verifyHostOwnership(userId, scopeIds) {
  if (scopeIds.accommodationIds.length > 0) {
    const ownedAcc = await Accommodation.countDocuments({
      _id: { $in: scopeIds.accommodationIds },
      hostId: userId,
    });
    if (ownedAcc !== scopeIds.accommodationIds.length) {
      return 'Bạn chỉ có thể tạo ưu đãi cho cơ sở lưu trú của mình.';
    }
  }
  if (scopeIds.rentalRoomIds.length > 0) {
    const ownedRentals = await RentalRoom.countDocuments({
      _id: { $in: scopeIds.rentalRoomIds },
      hostId: userId,
    });
    if (ownedRentals !== scopeIds.rentalRoomIds.length) {
      return 'Bạn chỉ có thể tạo ưu đãi cho phòng trọ / căn hộ của mình.';
    }
  }
  return null;
}

// GET /api/promotions
export async function getPromotions(req, res) {
  try {
    const admin = isAdmin(req);
    const { ownerType, isActive, accommodationId, roomId, rentalRoomId } = req.query;
    const filter = {};

    if (!admin) {
      if (req.user?.userId) {
        filter.$or = [
          { ownerType: 'HOST', hostId: req.user.userId },
          { ownerType: 'ADMIN', isActive: true },
        ];
      } else {
        filter.isActive = true;
      }
    } else if (ownerType && ownerType !== 'ALL') {
      filter.ownerType = String(ownerType).toUpperCase();
    }

    if (isActive !== undefined && isActive !== 'ALL') {
      filter.isActive = String(isActive).toLowerCase() === 'true';
    }
    if (accommodationId && mongoose.Types.ObjectId.isValid(accommodationId)) {
      filter.accommodationIds = accommodationId;
    }
    if (roomId && mongoose.Types.ObjectId.isValid(roomId)) {
      filter.roomIds = roomId;
    }
    if (rentalRoomId && mongoose.Types.ObjectId.isValid(rentalRoomId)) {
      filter.rentalRoomIds = rentalRoomId;
    }

    const list = await Promotion.find(filter)
      .populate('hostId', 'fullName phone')
      .populate('accommodationIds', 'title category')
      .sort({ priority: -1, createdAt: -1 });

    res.json({ success: true, total: list.length, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/promotions
export async function createPromotion(req, res) {
  try {
    const admin = isAdmin(req);
    const body = req.body || {};

    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) {
      return res.status(400).json({ success: false, message: 'Khoảng thời gian ưu đãi không hợp lệ.' });
    }

    const scope = String(body.scope || (admin ? 'ALL_PLATFORM' : 'SPECIFIC_ACCOMMODATIONS')).toUpperCase();
    if (!admin && scope === 'ALL_PLATFORM') {
      return res.status(403).json({ success: false, message: 'Host không thể tạo ưu đãi toàn hệ thống.' });
    }

    const scopeIds = normalizeScopeIds(body);
    const ownerType = admin && body.ownerType === 'HOST' ? 'HOST' : admin ? 'ADMIN' : 'HOST';
    const hostId = ownerType === 'HOST' ? (admin ? body.hostId || null : req.user.userId) : null;

    if (!admin) {
      const ownershipErr = await verifyHostOwnership(req.user.userId, scopeIds);
      if (ownershipErr) {
        return res.status(403).json({ success: false, message: ownershipErr });
      }
    }

    const costBearer = ownerType === 'ADMIN' ? 'PLATFORM' : 'HOST';
    const { type: discountType, value: discountValue } = normalizeDiscountInput(
      body.discountType,
      body.discountValue,
      ownerType === 'HOST'
    );

    const created = await Promotion.create({
      name: String(body.name || '').trim(),
      description: String(body.description || '').trim(),
      ownerType,
      createdBy: req.user.userId,
      hostId,
      costBearer,
      discountType,
      discountValue,
      maxDiscountAmount:
        body.maxDiscountAmount !== undefined && body.maxDiscountAmount !== null && body.maxDiscountAmount !== ''
          ? Math.max(0, Number(body.maxDiscountAmount))
          : null,
      scope,
      ...scopeIds,
      bookingModes:
        Array.isArray(body.bookingModes) && body.bookingModes.length > 0
          ? body.bookingModes.map((m) => String(m).toUpperCase())
          : ['HOURLY', 'OVERNIGHT', 'DAILY'],
      startDate,
      endDate,
      priority: admin ? Number(body.priority || 0) : 0,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    });

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

// PATCH /api/promotions/:id
export async function updatePromotion(req, res) {
  try {
    const promo = await Promotion.findById(req.params.id);
    if (!promo) return res.status(404).json({ success: false, message: 'Không tìm thấy ưu đãi.' });

    const admin = isAdmin(req);
    if (!admin && String(promo.hostId) !== String(req.user.userId)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền sửa ưu đãi này.' });
    }

    const body = req.body || {};
    if (body.name !== undefined) promo.name = String(body.name).trim();
    if (body.description !== undefined) promo.description = String(body.description).trim();

    const isHostOwner = promo.ownerType === 'HOST';
    const nextType = body.discountType !== undefined ? body.discountType : promo.discountType;
    const nextVal = body.discountValue !== undefined ? body.discountValue : promo.discountValue;
    const normalizedDiscount = normalizeDiscountInput(nextType, nextVal, isHostOwner);
    promo.discountType = normalizedDiscount.type;
    promo.discountValue = normalizedDiscount.value;

    if (body.maxDiscountAmount !== undefined) {
      promo.maxDiscountAmount =
        body.maxDiscountAmount === null || body.maxDiscountAmount === ''
          ? null
          : Math.max(0, Number(body.maxDiscountAmount));
    }
    if (body.startDate) promo.startDate = new Date(body.startDate);
    if (body.endDate) promo.endDate = new Date(body.endDate);
    if (body.priority !== undefined && admin) promo.priority = Number(body.priority);
    if (body.isActive !== undefined) promo.isActive = Boolean(body.isActive);

    if (body.scope !== undefined) {
      const nextScope = String(body.scope).toUpperCase();
      if (!admin && nextScope === 'ALL_PLATFORM') {
        return res.status(403).json({ success: false, message: 'Host không thể đặt scope toàn hệ thống.' });
      }
      const scopeIds = normalizeScopeIds(body);
      if (!admin) {
        const ownershipErr = await verifyHostOwnership(req.user.userId, scopeIds);
        if (ownershipErr) {
          return res.status(403).json({ success: false, message: ownershipErr });
        }
      }
      promo.scope = nextScope;
      promo.accommodationIds = scopeIds.accommodationIds;
      promo.roomIds = scopeIds.roomIds;
      promo.rentalRoomIds = scopeIds.rentalRoomIds;
    }

    if (Array.isArray(body.bookingModes) && body.bookingModes.length > 0) {
      promo.bookingModes = body.bookingModes.map((m) => String(m).toUpperCase());
    }

    promo.costBearer = promo.ownerType === 'ADMIN' ? 'PLATFORM' : 'HOST';
    await promo.save();

    res.json({ success: true, data: promo });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

// DELETE /api/promotions/:id
export async function deletePromotion(req, res) {
  try {
    const promo = await Promotion.findById(req.params.id);
    if (!promo) return res.status(404).json({ success: false, message: 'Không tìm thấy ưu đãi.' });

    const admin = isAdmin(req);
    if (!admin && String(promo.hostId) !== String(req.user.userId)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa ưu đãi này.' });
    }

    await promo.deleteOne();
    res.json({ success: true, message: 'Đã xóa ưu đãi.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}