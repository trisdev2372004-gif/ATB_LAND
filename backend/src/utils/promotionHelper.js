import mongoose from 'mongoose';
import Promotion from '../models/Promotion.js';
import Voucher from '../models/Voucher.js';
import Booking from '../models/Booking.js';
import Accommodation from '../models/Accommodation.js';
import Room from '../models/Room.js';
import { applyProfitMarkup, resolveProfitPercent } from './pricingHelper.js';

const DEFAULT_HOST_MAX_DISCOUNT_PERCENT = 40;

function toIdString(val) {
  if (!val) return '';
  return typeof val === 'object' ? String(val._id || val.id || '') : String(val);
}

function isWithinDateRange(doc, now = new Date()) {
  if (!doc || doc.isActive === false) return false;
  const start = doc.startDate ? new Date(doc.startDate).getTime() : 0;
  const end = doc.endDate ? new Date(doc.endDate).getTime() : Infinity;
  const t = now.getTime();
  return t >= start && t <= end;
}

export function resolveCostBearer(doc) {
  if (!doc) return 'PLATFORM';
  if (doc.costBearer) return String(doc.costBearer).toUpperCase();
  const ownerType = String(doc.ownerType || '').toUpperCase();
  const sourceType = String(doc.sourceType || '').toUpperCase();
  if (ownerType === 'HOST' || sourceType === 'HOST_CREATED') return 'HOST';
  return 'PLATFORM';
}

function matchesScope(doc, { accommodationId, roomId, rentalRoomId, hostId, bookingMode }) {
  const bearer = resolveCostBearer(doc);
  const docHostId = toIdString(doc.hostId || doc.assignedHostId);

  if (bearer === 'HOST' && hostId && docHostId && docHostId !== toIdString(hostId)) {
    return false;
  }

  if (Array.isArray(doc.bookingModes) && doc.bookingModes.length > 0 && bookingMode) {
    if (!doc.bookingModes.includes(String(bookingMode).toUpperCase())) return false;
  }

  const scope = doc.scope || 'ALL_PLATFORM';
  if (scope === 'ALL_PLATFORM') return true;
  if (scope === 'SPECIFIC_ACCOMMODATIONS') {
    return (
      accommodationId &&
      (doc.accommodationIds || []).some((id) => toIdString(id) === toIdString(accommodationId))
    );
  }
  if (scope === 'SPECIFIC_ROOMS') {
    return roomId && (doc.roomIds || []).some((id) => toIdString(id) === toIdString(roomId));
  }
  if (scope === 'SPECIFIC_RENTAL_ROOMS') {
    return (
      rentalRoomId &&
      (doc.rentalRoomIds || []).some((id) => toIdString(id) === toIdString(rentalRoomId))
    );
  }
  return false;
}

export function calcDiscountAmount(doc, baseAmount, { maxPercentCap = null } = {}) {
  const amount = Math.max(0, Number(baseAmount || 0));
  if (amount <= 0 || !doc) return 0;

  let discount = 0;
  if (doc.discountType === 'PERCENT') {
    const rawPct = Number(doc.discountValue || 0);
    const effectivePct = maxPercentCap !== null ? Math.min(rawPct, maxPercentCap) : rawPct;
    discount = (amount * effectivePct) / 100;
    if (doc.maxDiscountAmount !== null && doc.maxDiscountAmount !== undefined) {
      discount = Math.min(discount, Number(doc.maxDiscountAmount));
    }
  } else {
    discount = Number(doc.discountValue || 0);
  }

  return Math.max(0, Math.min(amount, Math.round(discount)));
}

export async function findApplicablePromotions({
  accommodationId = null,
  roomId = null,
  rentalRoomId = null,
  hostId = null,
  bookingMode = null,
  now = new Date(),
}) {
  const orConds = [{ scope: 'ALL_PLATFORM' }];
  if (accommodationId && mongoose.Types.ObjectId.isValid(accommodationId)) {
    orConds.push({ scope: 'SPECIFIC_ACCOMMODATIONS', accommodationIds: accommodationId });
  }
  if (roomId && mongoose.Types.ObjectId.isValid(roomId)) {
    orConds.push({ scope: 'SPECIFIC_ROOMS', roomIds: roomId });
  }
  if (rentalRoomId && mongoose.Types.ObjectId.isValid(rentalRoomId)) {
    orConds.push({ scope: 'SPECIFIC_RENTAL_ROOMS', rentalRoomIds: rentalRoomId });
  }

  const candidates = await Promotion.find({
    isActive: true,
    startDate: { $lte: now },
    endDate: { $gte: now },
    $or: orConds,
  })
    .sort({ priority: -1, createdAt: -1 })
    .lean();

  return candidates.filter((p) =>
    matchesScope(p, { accommodationId, roomId, rentalRoomId, hostId, bookingMode })
  );
}

export async function validateAndComputeVoucher({
  code,
  userId = null,
  orderValue = 0,
  accommodationId = null,
  roomId = null,
  rentalRoomId = null,
  hostId = null,
  bookingMode = null,
  now = new Date(),
}) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) {
    return { valid: false, message: 'Mã voucher không hợp lệ.' };
  }

  const voucher = await Voucher.findOne({ code: normalizedCode }).lean();
  if (!voucher) {
    return { valid: false, message: 'Không tìm thấy mã voucher.' };
  }
  if (!isWithinDateRange(voucher, now)) {
    return { valid: false, message: 'Voucher đã hết hạn hoặc chưa đến thời gian áp dụng.' };
  }
  if (Number(voucher.usedCount || 0) >= Number(voucher.totalQuantity || 0)) {
    return { valid: false, message: 'Voucher đã hết số lượng.' };
  }
  if (Number(orderValue || 0) < Number(voucher.minOrderValue || 0)) {
    return {
      valid: false,
      message: `Đơn hàng tối thiểu ${Number(voucher.minOrderValue || 0).toLocaleString('vi-VN')}đ để dùng voucher.`,
    };
  }

  // Kiểm tra voucher cấp riêng cho user (nếu có)
  const targetUserId = toIdString(voucher.assignedUserId || voucher.userId);
  if (targetUserId) {
    if (!userId || toIdString(userId) !== targetUserId) {
      return { valid: false, message: 'Voucher này chỉ áp dụng cho tài khoản được cấp.' };
    }
  }

  // Kiểm tra phạm vi Host cho voucher Host hoặc voucher Admin cấp riêng cho Host
  const bearer = resolveCostBearer(voucher);
  const assignedHostId = toIdString(voucher.assignedHostId || voucher.hostId);
  if (assignedHostId && hostId && assignedHostId !== toIdString(hostId)) {
    return { valid: false, message: 'Voucher không áp dụng cho cơ sở lưu trú này.' };
  }

  if (!matchesScope(voucher, { accommodationId, roomId, rentalRoomId, hostId, bookingMode })) {
    return { valid: false, message: 'Voucher không áp dụng cho phòng/cơ sở đã chọn.' };
  }

  if (userId && Number(voucher.usageLimitPerUser || 0) > 0) {
    const usedByUser = await Booking.countDocuments({
      guestId: userId,
      'appliedVoucher.voucherId': voucher._id,
      status: { $nin: ['CANCELLED', 'REJECTED', 'EXPIRED'] },
    });
    if (usedByUser >= Number(voucher.usageLimitPerUser)) {
      return { valid: false, message: 'Bạn đã đạt giới hạn lượt sử dụng voucher này.' };
    }
  }

  const maxPercentCap = bearer === 'HOST' ? DEFAULT_HOST_MAX_DISCOUNT_PERCENT : null;
  const discountAmount = calcDiscountAmount(voucher, orderValue, { maxPercentCap });

  return {
    valid: true,
    voucher: { ...voucher, costBearer: bearer },
    discountAmount,
  };
}

export function applyDiscountsToSettlement({
  hostSubtotal,
  platformProfit,
  customerTotal,
  promotions = [],
  voucherResult = null,
  hostMaxDiscountPercent = DEFAULT_HOST_MAX_DISCOUNT_PERCENT,
}) {
  const hostGrossBase = Math.max(0, Number(hostSubtotal || 0));
  const baseProfit = Math.max(0, Number(platformProfit || 0));
  const baseCustomer = Math.max(0, Number(customerTotal || 0));

  const maxHostAbsorbed = Math.round((hostGrossBase * hostMaxDiscountPercent) / 100);
  let hostAbsorbedDiscount = 0;
  let platformMarketingSubsidy = 0;
  let runningCustomerTotal = baseCustomer;

  const appliedPromotions = [];

  // 1. Áp dụng khuyến mãi niêm yết / flash deal
  for (const promo of promotions || []) {
    if (!promo || promo.isActive === false) continue;
    const bearer = resolveCostBearer(promo);

    let discountAmount = 0;
    if (bearer === 'HOST') {
      const remainingCap = Math.max(0, maxHostAbsorbed - hostAbsorbedDiscount);
      const raw = calcDiscountAmount(promo, runningCustomerTotal, {
        maxPercentCap: hostMaxDiscountPercent,
      });
      discountAmount = Math.min(raw, remainingCap);
      hostAbsorbedDiscount += discountAmount;
    } else {
      discountAmount = calcDiscountAmount(promo, runningCustomerTotal);
      platformMarketingSubsidy += discountAmount;
    }

    if (discountAmount <= 0) continue;
    runningCustomerTotal = Math.max(0, runningCustomerTotal - discountAmount);

    appliedPromotions.push({
      promotionId: promo._id,
      name: promo.name,
      ownerType: promo.ownerType,
      costBearer: bearer,
      discountAmount,
    });
  }

  // 2. Áp dụng Voucher (tách bạch HOST vs PLATFORM, tôn trọng stackableWithHost)
  let appliedVoucher = null;
  if (voucherResult?.valid && voucherResult.voucher) {
    const v = voucherResult.voucher;
    const bearer = resolveCostBearer(v);
    const hasHostPromo = appliedPromotions.some((p) => p.costBearer === 'HOST');
    const allowStack = v.stackableWithHost !== false && v.allowStackWithHost !== false;

    const canApply = bearer === 'HOST' || !hasHostPromo || allowStack;
    if (canApply) {
      let discountAmount = 0;
      if (bearer === 'HOST') {
        const remainingCap = Math.max(0, maxHostAbsorbed - hostAbsorbedDiscount);
        const raw = calcDiscountAmount(v, runningCustomerTotal, {
          maxPercentCap: hostMaxDiscountPercent,
        });
        discountAmount = Math.min(raw, remainingCap);
        hostAbsorbedDiscount += discountAmount;
      } else {
        discountAmount = calcDiscountAmount(v, runningCustomerTotal);
        platformMarketingSubsidy += discountAmount;
      }

      if (discountAmount > 0) {
        runningCustomerTotal = Math.max(0, runningCustomerTotal - discountAmount);
        appliedVoucher = {
          voucherId: v._id,
          code: v.code,
          ownerType: v.ownerType,
          costBearer: bearer,
          discountAmount,
        };
      }
    }
  }

  // 3. Đối soát: hoa hồng sàn tính trên hostGrossBase; Host chịu hostAbsorbedDiscount;
  // Admin chịu platformMarketingSubsidy (không làm giảm payout/hoa hồng gốc của Host).
  const hostNetPayout = Math.max(0, hostGrossBase - baseProfit - hostAbsorbedDiscount);

  return {
    appliedPromotions,
    appliedVoucher,
    profitSummaryPatch: {
      hostGrossBase,
      originalHostSubtotal: hostGrossBase,
      originalCustomerTotal: baseCustomer,
      hostDiscountTotal: hostAbsorbedDiscount,
      platformMarketingSubsidy,
      platformDiscountTotal: platformMarketingSubsidy, // giữ tương thích với code cũ
      hostSubtotal: Math.max(0, hostGrossBase - hostAbsorbedDiscount),
      hostNetPayout,
      platformProfit: baseProfit,
      customerTotal: runningCustomerTotal,
    },
  };
}

export async function syncAccommodationMinPrice(accommodationId) {
  if (!accommodationId || !mongoose.Types.ObjectId.isValid(accommodationId)) return;

  const [acc, rooms] = await Promise.all([
    Accommodation.findById(accommodationId).lean(),
    Room.find({ accommodationId, status: 'ACTIVE' }).lean(),
  ]);
  if (!acc) return;

  let minCustomerPrice = Infinity;
  for (const r of rooms) {
    for (const u of r.roomUnits || []) {
      if (u.status === 'INACTIVE' || u.status === 'MAINTENANCE') continue;
      for (const pkg of u.ratePackages || []) {
        if (pkg.isActive === false) continue;
        const raw = Number(pkg.price ?? 0);
        if (raw <= 0) continue;

        const rate = resolveProfitPercent(pkg, acc);
        const { customerPrice } = applyProfitMarkup(raw, rate);
        if (customerPrice < minCustomerPrice) {
          minCustomerPrice = customerPrice;
        }
      }
    }
  }

  if (minCustomerPrice !== Infinity) {
    await Accommodation.findByIdAndUpdate(accommodationId, {
      $set: { 'pricing.minNightlyPrice': minCustomerPrice },
    });
  }
}

export function enrichPackageWithPromotions(pkg, { accommodationId, roomId, promotions = [] }) {
  const baseObj = typeof pkg?.toObject === 'function' ? pkg.toObject() : { ...pkg };
  const baseCustomerPrice = Number(baseObj.customerPrice ?? baseObj.price ?? 0);
  const mode = String(baseObj.bookingMode || 'OVERNIGHT').toUpperCase();

  const applicable = (promotions || []).filter((p) => {
    if (!p || p.isActive === false) return false;
    if (
      Array.isArray(p.bookingModes) &&
      p.bookingModes.length > 0 &&
      !p.bookingModes.includes(mode)
    ) {
      return false;
    }
    if (p.scope === 'ALL_PLATFORM') return true;
    if (p.scope === 'SPECIFIC_ACCOMMODATIONS') {
      return (p.accommodationIds || []).some((id) => toIdString(id) === toIdString(accommodationId));
    }
    if (p.scope === 'SPECIFIC_ROOMS') {
      return (p.roomIds || []).some((id) => toIdString(id) === toIdString(roomId));
    }
    return false;
  });

  let running = baseCustomerPrice;
  let totalDiscount = 0;

  for (const p of applicable) {
    const bearer = resolveCostBearer(p);
    const d = calcDiscountAmount(p, running, {
      maxPercentCap: bearer === 'HOST' ? DEFAULT_HOST_MAX_DISCOUNT_PERCENT : null,
    });
    running -= d;
    totalDiscount += d;
  }

  return {
    ...baseObj,
    originalCustomerPrice: baseCustomerPrice,
    discountedCustomerPrice: Math.max(0, running),
    packageDiscountAmount: totalDiscount,
    hasPackageDiscount: totalDiscount > 0 && running < baseCustomerPrice,
  };
}