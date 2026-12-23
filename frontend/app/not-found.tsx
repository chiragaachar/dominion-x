import Link from "next/link";
import { Opening } from "../src/Brand";
export default function Missing() {
  return (
    <Opening>
      Page unavailable · <Link href="/">Open Dominion X</Link>
    </Opening>
  );
}
