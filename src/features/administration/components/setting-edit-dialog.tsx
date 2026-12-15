"use client";

import React, { useState, useTransition } from "react";
import {
  X,
  Play,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Save,
  ShieldAlert,
} from "lucide-react";
import type { SystemSettingItem } from "../types/system";
import { testSystemIntegration } from "../actions/test-system-integration";
import { updateSystemSetting } from "../actions/update-system-setting";

interface SettingEditDialogProps {
  setting: SystemSettingItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function SettingEditForm({
  setting,
  onClose,
  onSuccess,
}: {
  setting: SystemSettingItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [jsonText, setJsonText] = useState<string>(() =>
    JSON.stringify(setting.value, null, 2),
  );
  const [description, setDescription] = useState<string>(
    () => setting.description || "",
  );
  const [runPreflight, setRunPreflight] = useState<boolean>(true);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [isSaving, startSaving] = useTransition();

  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleTest = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    let parsedVal: unknown;
    try {
      parsedVal = JSON.parse(jsonText);
    } catch {
      setErrorMessage(
        "Invalid JSON format. Please correct syntax errors before testing.",
      );
      return;
    }

    setIsTesting(true);
    try {
      const res = await testSystemIntegration(setting.key, parsedVal);
      setTestResult({
        success: res.success,
        message: res.message,
        latencyMs: res.latencyMs,
      });
      if (!res.success) {
        setErrorMessage(`Pre-flight test failed: ${res.message}`);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Integration test execution failed.",
      );
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    let parsedVal: Record<string, unknown>;
    try {
      parsedVal = JSON.parse(jsonText);
    } catch {
      setErrorMessage(
        "Invalid JSON format. Please correct syntax errors before saving.",
      );
      return;
    }

    startSaving(async () => {
      const res = await updateSystemSetting({
        key: setting.key,
        value: parsedVal,
        description: description.trim() || null,
        runTestBeforeSave: runPreflight,
      });

      if (res.success) {
        setSuccessMessage(res.message || "Setting updated successfully.");
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 800);
      } else {
        setErrorMessage(res.error || "Failed to update system setting.");
        if (res.testResult) {
          setTestResult(res.testResult);
        }
      }
    });
  };

  return (
    <div className="w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl">
      <div className="flex items-center justify-between border-b border-gray-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-gray-900">
            Configure System Setting
          </h3>
          <p className="mt-0.5 font-mono text-xs font-semibold text-purple-700">
            {setting.key}
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-800">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="text-2xs leading-relaxed">
              <strong>Secret Storage Rule:</strong> Only non-secret technical
              configuration is permitted here. Passwords, API tokens, and
              service role keys are rejected by database check constraints.
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700">
            Description / Notes
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Operational description or context for this setting"
            className="mt-1 w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900 focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-gray-700">
              JSON Configuration Value
            </label>
            <button
              type="button"
              onClick={handleTest}
              disabled={isTesting || isSaving}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 hover:text-purple-700 disabled:opacity-50"
            >
              {isTesting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              <span>Test Integration Pre-flight</span>
            </button>
          </div>
          <textarea
            rows={8}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="mt-1 w-full rounded-xl border border-gray-300 bg-gray-50/50 p-3 font-mono text-xs text-gray-900 focus:border-purple-500 focus:bg-white focus:ring-1 focus:ring-purple-500"
          />
        </div>

        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
              testResult.success
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {testResult.success ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <div className="space-y-0.5">
              <span className="font-semibold">
                {testResult.success
                  ? "Pre-flight Verification Passed"
                  : "Pre-flight Verification Failed"}
              </span>
              <p className="text-2xs">{testResult.message}</p>
              {testResult.latencyMs !== undefined && (
                <p className="text-2xs text-gray-500">
                  Round-trip latency: {testResult.latencyMs}ms
                </p>
              )}
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-gray-100 pt-4">
          <label className="flex items-center gap-2 text-xs text-gray-600">
            <input
              type="checkbox"
              checked={runPreflight}
              onChange={(e) => setRunPreflight(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
            />
            <span>Run pre-flight integration test before saving</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isTesting}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <Save className="h-3.5 w-3.5" />
              <span>Save Setting</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function SettingEditDialog({
  setting,
  isOpen,
  onClose,
  onSuccess,
}: SettingEditDialogProps) {
  if (!isOpen || !setting) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <SettingEditForm
        key={setting.key}
        setting={setting}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    </div>
  );
}
