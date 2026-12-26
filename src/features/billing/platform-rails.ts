/**
 * Card payments and Smart Collect UPI settle into Stackivo's own Razorpay account, and nothing here
 * can pass that money on. Until that exists, no new payment may start on either. A payment that has
 * already started is still recorded when it arrives.
 */
export const PLATFORM_RAILS_ON = false;
export const RAILS_OFF = "This way of paying isn’t available. Please pay the sender directly.";
