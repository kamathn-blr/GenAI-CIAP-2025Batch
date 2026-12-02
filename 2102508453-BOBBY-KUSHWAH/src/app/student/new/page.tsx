"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { AiAssistantModal } from "@/components/ai/AiAssistantModal";
import { ComplaintCategory, ComplaintPriority, ComplaintAiAnalysis } from "@/types";
import { uploadComplaintImage } from "@/lib/supabase/storage";
import {
  Building2,
  MapPin,
  FileText,
  AlertCircle,
  Image as ImageIcon,
  CheckCircle2,
  ArrowRight,
  Zap,
  Droplets,
  Armchair,
  Sparkles,
  Wifi,
  Tv,
  HelpCircle,
  UploadCloud,
  Loader2,
} from "lucide-react";

export default function SubmitComplaintPage() {
  const router = useRouter();
  const { addComplaint } = useApp();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ComplaintCategory>("electrical");
  const [priority, setPriority] = useState<ComplaintPriority>("medium");
  const [building, setBuilding] = useState("C Block");
  const [block, setBlock] = useState("Block C");
  const [floor, setFloor] = useState("Floor 1");
  const [roomNumber, setRoomNumber] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [aiAnalysis, setAiAnalysis] = useState<ComplaintAiAnalysis | undefined>(undefined);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const categories = [
    { id: "electrical", label: "Electrical", icon: Zap, color: "text-amber-600 bg-amber-50" },
    { id: "plumbing", label: "Plumbing", icon: Droplets, color: "text-cyan-600 bg-cyan-50" },
    { id: "furniture", label: "Furniture", icon: Armchair, color: "text-orange-600 bg-orange-50" },
    { id: "cleaning", label: "Cleaning", icon: Sparkles, color: "text-teal-600 bg-teal-50" },
    { id: "internet", label: "Internet", icon: Wifi, color: "text-indigo-600 bg-indigo-50" },
    { id: "classroom_equipment", label: "Classroom Equipment", icon: Tv, color: "text-purple-600 bg-purple-50" },
    { id: "other", label: "Other", icon: HelpCircle, color: "text-slate-600 bg-slate-50" },
  ];

  const handleAiApply = (
    newCat: ComplaintCategory,
    newPrio: ComplaintPriority,
    analysis?: ComplaintAiAnalysis
  ) => {
    setCategory(newCat);
    setPriority(newPrio);
    if (analysis) {
      setAiAnalysis(analysis);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    if (!title.trim() || !description.trim() || !roomNumber.trim()) {
      setSubmitError("Please fill in the title, description, and room number.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ticketNumber = await addComplaint({
        title,
        description,
        category,
        priority,
        building,
        block,
        floor,
        roomNumber,
        imageUrls: imageUrl ? [imageUrl] : [],
        aiAnalysis,
      });
      setSubmittedTicket(ticketNumber);
    } catch (err: any) {
      setSubmitError(err?.message || "Failed to submit complaint.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Submit a Maintenance Complaint
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Report facility, plumbing, electrical, or classroom equipment faults across campus
          </p>
        </div>

        {/* Success Modal / Banner */}
        {submittedTicket && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-emerald-950">
              Complaint Successfully Registered!
            </h3>
            <p className="text-xs text-emerald-800">
              Your ticket has been generated:{" "}
              <strong className="font-mono text-sm bg-emerald-100 px-2 py-0.5 rounded">
                {submittedTicket}
              </strong>
            </p>
            <p className="text-xs text-emerald-700">
              An administrator will review and assign a technician shortly.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                onClick={() => router.push("/student/complaints")}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-all"
              >
                View My Complaints
              </button>
              <button
                onClick={() => {
                  setSubmittedTicket(null);
                  setTitle("");
                  setDescription("");
                  setRoomNumber("");
                  setImageUrl("");
                }}
                className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs rounded-xl transition-all"
              >
                Submit Another
              </button>
            </div>
          </div>
        )}

        {!submittedTicket && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {submitError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{submitError}</span>
              </div>
            )}
            {/* Step 1: Select Category */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                  1
                </span>
                <span>Select Complaint Category</span>
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
                {categories.map((cat) => {
                  const Icon = cat.icon;
                  const isSelected = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id as ComplaintCategory)}
                      className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-500/20 shadow-sm"
                          : "border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-slate-50"
                      }`}
                    >
                      <div className={`p-2 rounded-lg mb-1.5 ${cat.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-800 leading-tight">
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Location Details */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                  2
                </span>
                <span>Location Information</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Campus Building
                  </label>
                  <select
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="C Block">C Block</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Block / Wing
                  </label>
                  <select
                    value={block}
                    onChange={(e) => setBlock(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Block C">Block C</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Floor Level
                  </label>
                  <select
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Floor 1">Floor 1</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Room / Lab Number *
                  </label>
                  <select
                    required
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="" disabled>
                      Select room (C1–C10 / Diamond Room)
                    </option>
                    <option value="C1">C1</option>
                    <option value="C2">C2</option>
                    <option value="C3">C3</option>
                    <option value="C4">C4</option>
                    <option value="C5">C5</option>
                    <option value="C6">C6</option>
                    <option value="C7">C7</option>
                    <option value="C8">C8</option>
                    <option value="C9">C9</option>
                    <option value="C10">C10</option>
                    <option value="Diamond Room">Diamond Room</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Step 3: Description, AI Assistant & Priority */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                  3
                </span>
                <span>Issue Details & AI Triage</span>
              </h3>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Short Issue Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Overhead projector flickering and burning smell in LH-201"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Detailed Problem Description *
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Describe exactly what happened, when it started, and any immediate hazard..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Gemini AI Assistant Component */}
              <AiAssistantModal
                description={description}
                location={`${building}, ${block}, ${floor} ${roomNumber}`}
                onApply={handleAiApply}
                onAnalysisReady={setAiAnalysis}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority Level
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 uppercase"
                  >
                    <option value="low">Low (Standard Maintenance)</option>
                    <option value="medium">Medium (Requires attention)</option>
                    <option value="high">High (Impairs academic work)</option>
                    <option value="critical">Critical (Immediate safety hazard)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Photo Evidence (Supabase Storage / URL)
                  </label>
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <label className="flex-1 cursor-pointer flex items-center justify-center gap-2 px-3 py-2 bg-slate-50 border border-dashed border-slate-300 hover:border-blue-400 rounded-lg text-xs font-medium text-slate-700 transition-colors">
                        {isUploadingImage ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                            <span>Uploading to Supabase...</span>
                          </>
                        ) : (
                          <>
                            <UploadCloud className="w-4 h-4 text-blue-600" />
                            <span>Upload Image File</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={isUploadingImage}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setIsUploadingImage(true);
                            setUploadError("");
                            const result = await uploadComplaintImage(file);
                            setIsUploadingImage(false);
                            if (result.url) {
                              setImageUrl(result.url);
                            } else {
                              // If Supabase credentials are not yet entered, preview via blob URL
                              const blobUrl = URL.createObjectURL(file);
                              setImageUrl(blobUrl);
                            }
                          }}
                        />
                      </label>
                    </div>

                    <div className="relative">
                      <ImageIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        placeholder="Or paste image URL (e.g. Unsplash)..."
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>

                    {imageUrl && (
                      <div className="flex items-center gap-2 p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="truncate flex-1">Image Attached: {imageUrl}</span>
                        <button
                          type="button"
                          onClick={() => setImageUrl("")}
                          className="text-emerald-700 hover:text-emerald-900 font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => router.back()}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
              >
                <span>{isSubmitting ? "Submitting Ticket..." : "Submit Complaint"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </DashboardLayout>
  );
}

