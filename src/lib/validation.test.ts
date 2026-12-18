import { describe, it, expect } from 'vitest';
import { validateFormInputs } from './validation';
import type { FormState } from './validation';

function validState(overrides: Partial<FormState> = {}): FormState {
  return {
    refPrice: 10000,
    refQuantity: 5,
    refDiscount: 1000,
    targetPpn: 5500,
    priceMin: 9000,
    priceMax: 11000,
    discountMin: 0,
    discountMax: 2000,
    qtyMin: 4,
    qtyMax: 6,
    isPriceLocked: false,
    isQtyLocked: false,
    isDiscountLocked: false,
    ...overrides,
  };
}

describe('validateFormInputs', () => {
  it('returns no errors for a fully valid unlocked state', () => {
    expect(validateFormInputs(validState())).toEqual([]);
  });

  it('errors when unlocked priceMin > priceMax', () => {
    const errors = validateFormInputs(validState({ priceMin: 12000, priceMax: 11000 }));
    expect(errors).toContain('Harga Min tidak boleh lebih besar dari Harga Max');
  });

  it('does not error on priceMin > priceMax when price is locked', () => {
    const errors = validateFormInputs(
      validState({ isPriceLocked: true, priceMin: 12000, priceMax: 11000 })
    );
    expect(errors).not.toContain('Harga Min tidak boleh lebih besar dari Harga Max');
    expect(errors).toEqual([]);
  });

  it('errors when refPrice is zero', () => {
    expect(validateFormInputs(validState({ refPrice: 0 }))).toContain(
      'Harga satuan acuan harus positif'
    );
  });

  it('errors when refPrice is null', () => {
    expect(validateFormInputs(validState({ refPrice: null }))).toContain(
      'Harga satuan acuan harus positif'
    );
  });

  it('errors when refDiscount is negative', () => {
    expect(validateFormInputs(validState({ refDiscount: -1 }))).toContain(
      'Potongan acuan tidak boleh negatif'
    );
  });

  it('errors when unlocked discountMin > discountMax', () => {
    const errors = validateFormInputs(validState({ discountMin: 3000, discountMax: 2000 }));
    expect(errors).toContain('Potongan Min tidak boleh lebih besar dari Potongan Max');
  });

  it('does not error on discountMin > discountMax when discount is locked', () => {
    const errors = validateFormInputs(
      validState({ isDiscountLocked: true, discountMin: 3000, discountMax: 2000 })
    );
    expect(errors).not.toContain('Potongan Min tidak boleh lebih besar dari Potongan Max');
    expect(errors).toEqual([]);
  });

  it('errors when unlocked qtyMin > qtyMax', () => {
    const errors = validateFormInputs(validState({ qtyMin: 7, qtyMax: 6 }));
    expect(errors).toContain('Qty Min tidak boleh lebih besar dari Qty Max');
  });

  it('does not error on qtyMin > qtyMax when quantity is locked', () => {
    const errors = validateFormInputs(
      validState({ isQtyLocked: true, qtyMin: 7, qtyMax: 6 })
    );
    expect(errors).not.toContain('Qty Min tidak boleh lebih besar dari Qty Max');
    expect(errors).toEqual([]);
  });
});
