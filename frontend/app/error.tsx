"use client";
import { Opening } from "../src/Brand";
export default function Recovery({ reset }: { reset: () => void }) {
  return (
    <Opening>
      Workspace interrupted. Unsaved edits may be lost.{" "}
      <button className="primary" onClick={reset}>
        Try again
      </button>
    </Opening>
  );
}
