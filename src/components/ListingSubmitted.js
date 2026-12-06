"use client";

import { CircleCheck } from "lucide-react";
import PaidPlanOffer from "@/components/PaidPlanOffer";

/** Shown after an owner submits a listing: confirmation plus the paid-plan offer. */
export default function ListingSubmitted({ listing, onPostAnother, onChange }) {
  return (
    <div className="space-y-5">
      <div className="card animate-scale-in p-6 text-center shadow-card sm:p-8">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success/10 text-success">
          <CircleCheck className="h-7 w-7" />
        </span>
        <h2 className="mt-4 text-2xl font-bold text-ink">Your free listing is done!</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          <span className="font-semibold text-ink">{listing.title}</span> has been submitted. Our team will
          verify it and publish it within 24 hours.
        </p>
      </div>

      <PaidPlanOffer listing={listing} onChange={onChange} />

      <div className="text-center">
        <button type="button" onClick={onPostAnother} className="btn btn-outline">
          Post another property
        </button>
      </div>
    </div>
  );
}
