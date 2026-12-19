/**
 * Form-level validation for simulation inputs.
 * Separate from simulator.ts validation — this runs in the UI before submission.
 */

export interface FormState {
  refPrice: number | null;
  refQuantity: number | null;
  refDiscount: number | null;
  targetPpn: number | null;
  priceMin: number | null;
  priceMax: number | null;
  discountMin: number | null;
  discountMax: number | null;
  qtyMin: number | null;
  qtyMax: number | null;
  isPriceLocked: boolean;
  isQtyLocked: boolean;
  isDiscountLocked: boolean;
}

export interface ValidationErrorDetail {
  message: string;
  /** Input element ids responsible for this error, for aria-invalid wiring. */
  fields: string[];
}

/**
 * Validate form inputs and return tagged errors (message + field ids).
 * Empty array = valid.
 */
export function validateFormInputDetails(state: FormState): ValidationErrorDetail[] {
  const errors: ValidationErrorDetail[] = [];

  if (!state.refPrice || state.refPrice <= 0) {
    errors.push({ message: "Harga satuan acuan harus positif", fields: ["ref-price"] });
  }
  if (!state.refQuantity || state.refQuantity <= 0) {
    errors.push({ message: "Kuantitas acuan harus positif", fields: ["ref-qty"] });
  }
  if (state.refDiscount !== null && state.refDiscount < 0) {
    errors.push({ message: "Potongan acuan tidak boleh negatif", fields: ["ref-discount"] });
  }
  if (!state.targetPpn || state.targetPpn <= 0) {
    errors.push({ message: "Target PPN harus positif", fields: ["target-ppn"] });
  }

  // Only validate ranges if not locked. When locked, the ref* values
  // above are validated instead — priceMin/priceMax etc. are not used.
  if (!state.isPriceLocked) {
    if (state.priceMin !== null && state.priceMax !== null && state.priceMin > state.priceMax) {
      errors.push({
        message: "Harga Min tidak boleh lebih besar dari Harga Max",
        fields: ["price-min", "price-max"],
      });
    }
  }
  if (!state.isDiscountLocked) {
    if (state.discountMin !== null && state.discountMax !== null && state.discountMin > state.discountMax) {
      errors.push({
        message: "Potongan Min tidak boleh lebih besar dari Potongan Max",
        fields: ["discount-min", "discount-max"],
      });
    }
  }
  if (!state.isQtyLocked) {
    if (state.qtyMin !== null && state.qtyMax !== null && state.qtyMin > state.qtyMax) {
      errors.push({
        message: "Qty Min tidak boleh lebih besar dari Qty Max",
        fields: ["qty-min", "qty-max"],
      });
    }
  }

  return errors;
}

/**
 * Validate form inputs and return array of error messages.
 * Empty array = valid.
 */
export function validateFormInputs(state: FormState): string[] {
  return validateFormInputDetails(state).map((d) => d.message);
}
