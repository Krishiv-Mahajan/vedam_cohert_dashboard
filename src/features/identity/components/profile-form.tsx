"use client";

import React, { useState } from "react";
import type {
  UserProfile,
  ProfileContactDetails,
  UpdateProfileInput,
} from "../types/profile";
import { updateProfile } from "../actions/update-profile";

interface ProfileFormProps {
  profile: UserProfile | null;
  contactDetails?: ProfileContactDetails | null;
}

export function ProfileForm({ profile, contactDetails }: ProfileFormProps) {
  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [displayName, setDisplayName] = useState(profile?.display_name || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [phone, setPhone] = useState(contactDetails?.phone || "");
  const [personalEmail, setPersonalEmail] = useState(
    contactDetails?.personal_email || "",
  );
  const [shareWithPod, setShareWithPod] = useState(
    contactDetails?.share_with_pod ?? false,
  );

  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("saving");
    setErrorMessage(null);
    setFieldErrors({});

    const payload: UpdateProfileInput = {
      full_name: fullName.trim(),
      display_name: displayName.trim() || null,
      bio: bio.trim() || null,
      phone: phone.trim() || null,
      personal_email: personalEmail.trim() || null,
      share_with_pod: shareWithPod,
    };

    const res = await updateProfile(payload);

    if (res.success) {
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 3000);
    } else {
      setStatus("error");
      setErrorMessage(res.error || "Failed to update profile.");
      if (res.fieldErrors) {
        setFieldErrors(res.fieldErrors);
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-card sm:p-7"
    >
      <div className="border-b border-border pb-4">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Personal Profile
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Update your member profile details visible to your pod and cohort.
        </p>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-[#fdece8] bg-[#fdece8] p-3.5 text-xs font-medium text-[#991b1b]">
          {errorMessage}
        </div>
      )}

      {status === "saved" && (
        <div className="flex items-center gap-2 rounded-xl border border-[#e3f6e8] bg-[#e3f6e8] p-3.5 text-xs font-medium text-[#166534]">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-4 w-4"
          >
            <path
              fillRule="evenodd"
              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
              clipRule="evenodd"
            />
          </svg>
          Profile updated successfully!
        </div>
      )}

      {/* Account Email (Read-Only) */}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-foreground">
          Account Email
        </label>
        <input
          type="email"
          disabled
          value={profile?.email || ""}
          className="h-11 w-full cursor-not-allowed rounded-xl border border-border bg-muted px-3.5 font-mono text-xs text-muted-foreground"
        />
        <p className="mt-1 text-[11px] text-muted-foreground">
          Managed by your Google OAuth identity provider.
        </p>
      </div>

      {/* Full Name */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="full_name"
            className="block text-xs font-semibold text-foreground"
          >
            Full Name
          </label>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {fullName.length}/200
          </span>
        </div>
        <input
          id="full_name"
          type="text"
          maxLength={200}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. Aditi Sharma"
          className="h-11 w-full rounded-xl border border-border bg-card px-3.5 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus:border-[#8a18ff] focus:ring-1 focus:ring-[#8a18ff] focus:outline-hidden"
        />
        {fieldErrors.full_name && (
          <p className="mt-1 text-xs text-[#991b1b]">{fieldErrors.full_name}</p>
        )}
      </div>

      {/* Display Name */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="display_name"
            className="block text-xs font-semibold text-foreground"
          >
            Preferred Display Name / Nickname
          </label>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {displayName.length}/80
          </span>
        </div>
        <input
          id="display_name"
          type="text"
          maxLength={80}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="e.g. Adi"
          className="h-11 w-full rounded-xl border border-border bg-card px-3.5 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus:border-[#8a18ff] focus:ring-1 focus:ring-[#8a18ff] focus:outline-hidden"
        />
        {fieldErrors.display_name && (
          <p className="mt-1 text-xs text-rose-600">
            {fieldErrors.display_name}
          </p>
        )}
      </div>

      {/* Bio */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label
            htmlFor="bio"
            className="block text-xs font-medium text-foreground"
          >
            Bio / About You
          </label>
          <span className="text-[11px] text-muted-foreground">
            {bio.length}/2,000
          </span>
        </div>
        <textarea
          id="bio"
          rows={3}
          maxLength={2000}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Brief intro about your technical interests, favorite stacks, or what you are excited to build in the cohort..."
          className="w-full rounded-lg border border-border bg-card p-3.5 text-sm leading-relaxed text-foreground shadow-card transition-colors placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden"
        />
        {fieldErrors.bio && (
          <p className="mt-1 text-xs text-rose-600">{fieldErrors.bio}</p>
        )}
      </div>

      {/* Section Divider: Contact & Pod Privacy */}
      <div className="border-t border-border pt-5">
        <h4 className="text-sm font-semibold text-foreground">
          Contact Details &amp; Pod Privacy
        </h4>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Optional secondary contact details for standups and pod collaboration.
        </p>
      </div>

      {/* Phone Number */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label
            htmlFor="phone"
            className="block text-xs font-medium text-foreground"
          >
            Phone Number (Optional)
          </label>
          <span className="text-[11px] text-muted-foreground">
            {phone.length}/32
          </span>
        </div>
        <input
          id="phone"
          type="tel"
          maxLength={32}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="e.g. +91 98765 43210"
          className="w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground shadow-card transition-colors placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden"
        />
        {fieldErrors.phone && (
          <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p>
        )}
      </div>

      {/* Personal Secondary Email */}
      <div>
        <label
          htmlFor="personal_email"
          className="mb-1 block text-xs font-medium text-foreground"
        >
          Secondary Personal Email (Optional)
        </label>
        <input
          id="personal_email"
          type="email"
          maxLength={320}
          value={personalEmail}
          onChange={(e) => setPersonalEmail(e.target.value)}
          placeholder="e.g. yourname.personal@gmail.com"
          className="w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground shadow-card transition-colors placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden"
        />
        {fieldErrors.personal_email && (
          <p className="mt-1 text-xs text-rose-600">
            {fieldErrors.personal_email}
          </p>
        )}
      </div>

      {/* Pod Sharing Privacy Toggle */}
      <div className="rounded-xl border border-[#d9c7f0] bg-[#f5ebff] p-4">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={shareWithPod}
            onChange={(e) => setShareWithPod(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#d9c7f0] text-primary focus:ring-[#8a18ff]"
          />
          <div>
            <span className="text-xs font-semibold text-[#530e99]">
              Share contact details with assigned pod peers and mentors
            </span>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#530e99]/80">
              Per Feature Book privacy rules, enabling this setting allows only
              your direct pod members and mentors to view your phone number and
              secondary email for daily standups and mission coordination. Other
              cohort members cannot see your contact details.
            </p>
          </div>
        </label>
        {fieldErrors.share_with_pod && (
          <p className="mt-1 text-xs text-[#991b1b]">
            {fieldErrors.share_with_pod}
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex justify-end border-t border-border pt-4">
        <button
          type="submit"
          disabled={status === "saving"}
          className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors duration-120 hover:bg-[#5c0fb0] active:bg-[#530e99] disabled:opacity-50"
        >
          {status === "saving" ? "Saving..." : "Save Profile"}
        </button>
      </div>
    </form>
  );
}
