import renderImage, { size as dimensions } from "@/components/marketing/social-image";

export const size = dimensions;
export const alt = "Stackivo · Spend less time chasing payments with Collectant";
export const contentType = "image/png";

export default function Image() {
  return renderImage();
}
