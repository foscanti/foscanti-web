import type { Metadata } from "next";
import HolidaySpinner from "@/components/HolidaySpinner";

export const metadata: Metadata = {
  title: "The Holiday Deflector | Michael Moss",
  description: "Spin the wheel for the perfect festive reply to that last-minute request.",
  // Kept out of search results while it's a seasonal easter egg.
  robots: "noindex, nofollow",
};

export default function Holiday() {
  return <HolidaySpinner />;
}
