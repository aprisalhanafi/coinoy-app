export const stagingOrigin='https://coinoy-staging-afi.pages.dev';
export const xenditWebhookPath='/api/partners/xendit/test-webhook';
export const testCheckoutAmount=15_000;
export const checkoutReference=/^coinoy-sbx-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const checkoutSessionId=/^ps-[a-f0-9]{24}$/i;
export const xenditBusinessId=/^[a-f0-9]{24}$/i;

export function checkoutIsSynthetic(value) {
  return checkoutSessionId.test(value?.payment_session_id??'') &&
    checkoutReference.test(value.reference_id??'') &&
    value.currency==='IDR' && value.country==='ID' && value.amount===testCheckoutAmount &&
    value.session_type==='PAY' && value.mode==='PAYMENT_LINK';
}
