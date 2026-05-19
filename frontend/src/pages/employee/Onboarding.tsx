import {
  type ChangeEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { FileText, ImageIcon, File, X, Plus, Upload } from "lucide-react";
import { PageWrapper, PageHeader } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { useAuth } from "../../context/useAuth";
import {
  onboarding as onboardingApi,
  employees as employeesApi,
} from "../../lib/api";

// ─── Types ────────────────────────────────────────────────────────────────────

type EducationEntry = {
  degree: string;
  institution: string;
  from: string;
  to: string;
  gpa: string;
  specialization: string;
};

type EmploymentEntry = {
  organization: string;
  position: string;
  from: string;
  to: string;
  duration: string;
};

type FieldErrors = Record<string, string>;

type LocalDoc = {
  localId: string;
  label: string;
  docType: string;
  file: File | null;
  previewUrl: string | null;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const GENDERS = ["Male", "Female", "Other"] as const;
const MARITAL_STATUSES = ["Single", "Married", "Widowed", "Divorced"] as const;

const DOC_TYPES = [
  "Profile Photo",
  "CNIC Front",
  "CNIC Back",
  "Experience Letter",
  "Degree Certificate",
  "Transcript",
  "Domicile",
  "Medical Certificate",
  "Other",
] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const CURRENT_YEAR = new Date().getFullYear();

function sanitizePhone(v: string) { return v.replace(/[^\d+\-()\s]/g, ""); }
function sanitizeCnic(v: string)  { return v.replace(/[^\d-]/g, ""); }
function sanitizeYear(v: string)  { return v.replace(/\D/g, "").slice(0, 4); }
function sanitizeGpa(v: string)   { return v.replace(/[^\d.]/g, ""); }

function emptyEducation(): EducationEntry {
  return { degree: "", institution: "", from: "", to: "", gpa: "", specialization: "" };
}

function emptyEmployment(): EmploymentEntry {
  return { organization: "", position: "", from: "", to: "", duration: "" };
}

function emptyLocalDoc(docType = ""): LocalDoc {
  return { localId: crypto.randomUUID(), label: docType, docType, file: null, previewUrl: null };
}

function getLocalDocIcon(file: File) {
  const mime = file.type ?? "";
  if (mime.startsWith("image/")) return <ImageIcon size={14} className="text-slate-500" />;
  if (mime === "application/pdf") return <FileText size={14} className="text-red-400" />;
  if (mime.includes("word") || mime.includes("document")) return <FileText size={14} className="text-blue-400" />;
  return <File size={14} className="text-slate-400" />;
}

// ─── CSS helpers ──────────────────────────────────────────────────────────────

const baseInput =
  "w-full rounded-lg border px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2";
const okInput = `${baseInput} border-slate-200 bg-slate-50 focus:border-teal-400 focus:ring-teal-500/30`;
const errInput = `${baseInput} border-red-300 bg-red-50 focus:border-red-400 focus:ring-red-400/20`;

const cardInput =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20";
const cardErrInput =
  "mt-1 w-full rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-slate-800 focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-400/20";

// ─── Component ────────────────────────────────────────────────────────────────

export default function Onboarding() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, refreshUser } = useAuth();

  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [docError, setDocError] = useState<string | null>(null);

  const [tempSessionId] = useState<string>(() => crypto.randomUUID());

  // Local docs — uploaded to backend only on final submit
  const [localDocs, setLocalDocs] = useState<LocalDoc[]>([
    emptyLocalDoc("Profile Photo"),
    emptyLocalDoc("CNIC Front"),
  ]);
  const docInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const localDocsRef = useRef(localDocs);
  useEffect(() => { localDocsRef.current = localDocs; }, [localDocs]);

  // Revoke blob URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      localDocsRef.current.forEach((d) => {
        if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
      });
    };
  }, []);

  const [personal, setPersonal] = useState({
    fullName: user?.name ?? "",
    cnic: "",
    dob: "",
    age: "",
    fatherHusbandName: "",
    parentOccupation: "",
    gender: "Male",
    bloodGroup: "",
    maritalStatus: "Single",
    religion: "",
    nationality: "",
    contactNumber: "",
    email: user?.email ?? "",
    emergencyContactName: "",
    emergencyContactRelation: "",
    emergencyContactNumber: "",
    presentAddress: "",
    permanentAddress: "",
  });

  // Auto-calculate age whenever DOB changes
  useEffect(() => {
    if (!personal.dob) return;
    const dob = new Date(personal.dob);
    if (isNaN(dob.getTime())) return;
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const dm = today.getMonth() - dob.getMonth();
    if (dm < 0 || (dm === 0 && today.getDate() < dob.getDate())) age--;
    if (age >= 0 && age <= 150) setPersonal((p) => ({ ...p, age: String(age) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personal.dob]);

  // Auto-fill from employee record if available
  useEffect(() => {
    if (!user?.employeeId) return;
    employeesApi.get(user.employeeId).then((emp) => {
      setPersonal((prev) => ({
        ...prev,
        fullName: prev.fullName || emp.name,
        email: prev.email || emp.email,
        contactNumber: prev.contactNumber || emp.phone || "",
        presentAddress: prev.presentAddress || emp.location || "",
      }));
    }).catch(() => { /* silently ignore — endpoint may require HR role */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [education, setEducation] = useState<EducationEntry[]>([emptyEducation()]);
  const [employment, setEmployment] = useState<EmploymentEntry[]>([emptyEmployment()]);

  const [declarations, setDeclarations] = useState({
    canContactEmployer: "Yes",
    hasRelativeAtCompany: "No",
    relativeDetails: "",
    hasMedicalCondition: "No",
    medicalCondition: "",
    hasCriminalRecord: "No",
    criminalDetails: "",
    certify: false,
  });

  const stepTitle =
    step === 1 ? "Personal Details"
    : step === 2 ? "Education & Employment"
    : "Review and Submit";

  // ── Field update helpers ──────────────────────────────────────────────────

  function updatePersonal(field: keyof typeof personal, value: string) {
    setPersonal((c) => ({ ...c, [field]: value }));
    if (fieldErrors[field]) setFieldErrors((e) => { const n = { ...e }; delete n[field]; return n; });
  }

  function updateEducation(index: number, field: keyof EducationEntry, value: string) {
    setEducation((c) => c.map((entry, idx) => idx === index ? { ...entry, [field]: value } : entry));
    const key = `edu_${index}_${field}`;
    if (fieldErrors[key]) setFieldErrors((e) => { const n = { ...e }; delete n[key]; return n; });
  }

  function updateEmployment(index: number, field: keyof EmploymentEntry, value: string) {
    setEmployment((c) => c.map((entry, idx) => idx === index ? { ...entry, [field]: value } : entry));
    const key = `emp_${index}_${field}`;
    if (fieldErrors[key]) setFieldErrors((e) => { const n = { ...e }; delete n[key]; return n; });
  }

  function addEducation() { setEducation((p) => [...p, emptyEducation()]); }
  function removeEducation(index: number) {
    if (education.length <= 1) return;
    setEducation((p) => p.filter((_, i) => i !== index));
  }
  function addEmployment() { setEmployment((p) => [...p, emptyEmployment()]); }
  function removeEmployment(index: number) {
    if (employment.length <= 1) return;
    setEmployment((p) => p.filter((_, i) => i !== index));
  }

  // ── Local doc helpers ─────────────────────────────────────────────────────

  function addLocalDoc() {
    setLocalDocs((prev) => [...prev, emptyLocalDoc()]);
  }

  function removeLocalDoc(index: number) {
    if (localDocs.length <= 2) return;
    setLocalDocs((prev) => {
      const doc = prev[index];
      if (doc.previewUrl) URL.revokeObjectURL(doc.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  }

  function updateLocalDoc(index: number, field: "label" | "docType", value: string) {
    setLocalDocs((prev) => prev.map((d, i) => i === index ? { ...d, [field]: value } : d));
  }

  function handleLocalDocFile(index: number, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    setLocalDocs((prev) =>
      prev.map((d, i) => {
        if (i !== index) return d;
        if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
        const label = d.label || d.docType || file.name;
        return { ...d, file, previewUrl, label };
      }),
    );
    e.target.value = "";
  }

  // ── Validation ────────────────────────────────────────────────────────────

  function validateStep1(): FieldErrors {
    const errors: FieldErrors = {};
    const req = (field: keyof typeof personal, label: string) => {
      if (!personal[field].trim()) errors[field] = `${label} is required`;
    };
    req("fullName", "Full name");
    req("cnic", "CNIC");
    req("dob", "Date of birth");
    req("age", "Age");
    req("fatherHusbandName", "Father's / husband's name");
    req("parentOccupation", "Occupation");
    req("bloodGroup", "Blood group");
    req("religion", "Religion");
    req("nationality", "Nationality");
    req("contactNumber", "Contact number");
    req("email", "Email");
    req("emergencyContactName", "Emergency contact name");
    req("emergencyContactRelation", "Emergency contact relation");
    req("emergencyContactNumber", "Emergency contact number");
    req("presentAddress", "Present address");
    req("permanentAddress", "Permanent address");

    if (personal.cnic && !/^\d{5}-\d{7}-\d$/.test(personal.cnic))
      errors.cnic = "CNIC must be in format XXXXX-XXXXXXX-X (digits only)";

    const phoneDigits = (v: string) => v.replace(/\D/g, "").length;
    if (personal.contactNumber && phoneDigits(personal.contactNumber) < 7)
      errors.contactNumber = "Enter a valid phone number (at least 7 digits)";
    if (personal.emergencyContactNumber && phoneDigits(personal.emergencyContactNumber) < 7)
      errors.emergencyContactNumber = "Enter a valid phone number (at least 7 digits)";

    if (personal.dob) {
      const dob = new Date(personal.dob);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (dob > today) {
        errors.dob = "Date of birth cannot be in the future";
      } else {
        let calcAge = today.getFullYear() - dob.getFullYear();
        const dm = today.getMonth() - dob.getMonth();
        if (dm < 0 || (dm === 0 && today.getDate() < dob.getDate())) calcAge--;
        if (calcAge < 18) errors.dob = "Must be at least 18 years old";
        else if (calcAge > 100) errors.dob = "Date of birth seems invalid (age > 100)";
      }
    }

    if (personal.age) {
      const age = parseInt(personal.age, 10);
      if (isNaN(age) || age < 18 || age > 100)
        errors.age = "Age must be between 18 and 100";
    }

    return errors;
  }

  function validateStep2(): FieldErrors {
    const errors: FieldErrors = {};
    const yearRe = /^\d{4}$/;

    education.forEach((e, i) => {
      if (!e.degree.trim()) errors[`edu_${i}_degree`] = "Degree is required";
      if (!e.institution.trim()) errors[`edu_${i}_institution`] = "Institution is required";
      if (!yearRe.test(e.from)) {
        errors[`edu_${i}_from`] = "Enter a 4-digit year";
      } else {
        const from = parseInt(e.from, 10);
        if (from > CURRENT_YEAR) errors[`edu_${i}_from`] = `Start year cannot be after ${CURRENT_YEAR}`;
      }
      if (!yearRe.test(e.to)) {
        errors[`edu_${i}_to`] = "Enter a 4-digit year";
      } else {
        const to = parseInt(e.to, 10);
        if (to > CURRENT_YEAR) errors[`edu_${i}_to`] = `End year cannot be after ${CURRENT_YEAR}`;
        else if (yearRe.test(e.from) && to < parseInt(e.from, 10))
          errors[`edu_${i}_to`] = "End year must be ≥ start year";
      }
      if (e.gpa.trim()) {
        const gpa = parseFloat(e.gpa);
        if (isNaN(gpa) || gpa < 0 || gpa > 4)
          errors[`edu_${i}_gpa`] = "GPA / CGPA must be between 0 and 4";
      }
    });

    employment.forEach((e, i) => {
      if (!e.organization.trim()) errors[`emp_${i}_organization`] = "Organization is required";
      if (!e.position.trim()) errors[`emp_${i}_position`] = "Position is required";
      if (!yearRe.test(e.from)) {
        errors[`emp_${i}_from`] = "Enter a 4-digit year";
      } else {
        const from = parseInt(e.from, 10);
        if (from > CURRENT_YEAR) errors[`emp_${i}_from`] = `Start year cannot be after ${CURRENT_YEAR}`;
      }
      if (!yearRe.test(e.to)) {
        errors[`emp_${i}_to`] = "Enter a 4-digit year";
      } else {
        const to = parseInt(e.to, 10);
        if (to > CURRENT_YEAR) errors[`emp_${i}_to`] = `End year cannot be after ${CURRENT_YEAR}`;
        else if (yearRe.test(e.from) && to < parseInt(e.from, 10))
          errors[`emp_${i}_to`] = "End year must be ≥ start year";
      }
    });

    return errors;
  }

  function handleNextStep() {
    if (step === 1) {
      const errors = validateStep1();
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        setStepErrors(["Please fill in all required fields before continuing."]);
        return;
      }
    }
    if (step === 2) {
      const errors = validateStep2();
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        setStepErrors(["Please fix the highlighted fields before continuing."]);
        return;
      }
    }
    setFieldErrors({});
    setStepErrors([]);
    if (step < 3) setStep(step + 1);
  }

  function previousStep() {
    setFieldErrors({});
    setStepErrors([]);
    if (step > 1) setStep(step - 1);
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  async function handleSubmit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (!declarations.certify) {
      toast("Please certify the form before submitting.", "error");
      return;
    }

    const docsWithFiles = localDocs.filter((d) => d.file !== null);
    if (docsWithFiles.length < 2) {
      setDocError("Please attach at least 2 documents (e.g. profile photo + CNIC or supporting document).");
      return;
    }
    setDocError(null);
    setIsSubmitting(true);

    try {
      // Upload all local docs to backend
      await Promise.all(
        docsWithFiles.map((d) =>
          onboardingApi.uploadDoc(tempSessionId, d.file!, d.label || d.docType || d.file!.name),
        ),
      );

      await onboardingApi.submit({
        tempSessionId,
        phone: personal.contactNumber || undefined,
        location: personal.presentAddress || undefined,
        cnic: personal.cnic || undefined,
        dob: personal.dob || undefined,
        age: personal.age ? parseInt(personal.age, 10) : undefined,
        gender: personal.gender || undefined,
        bloodGroup: personal.bloodGroup || undefined,
        maritalStatus: personal.maritalStatus || undefined,
        religion: personal.religion || undefined,
        nationality: personal.nationality || undefined,
        fatherHusbandName: personal.fatherHusbandName || undefined,
        parentOccupation: personal.parentOccupation || undefined,
        emergencyContactName: personal.emergencyContactName || undefined,
        emergencyContactRelation: personal.emergencyContactRelation || undefined,
        emergencyContactNumber: personal.emergencyContactNumber || undefined,
        permanentAddress: personal.permanentAddress || undefined,
        canContactEmployer: declarations.canContactEmployer || undefined,
        hasRelativeAtCompany: declarations.hasRelativeAtCompany || undefined,
        relativeDetails: declarations.relativeDetails || undefined,
        hasMedicalCondition: declarations.hasMedicalCondition || undefined,
        medicalCondition: declarations.medicalCondition || undefined,
        hasCriminalRecord: declarations.hasCriminalRecord || undefined,
        criminalDetails: declarations.criminalDetails || undefined,
        education: education.map((e) => ({
          degree: e.degree,
          institution: e.institution,
          specialization: e.specialization || undefined,
          gpa: e.gpa ? parseFloat(e.gpa) : undefined,
          from: e.from,
          to: e.to,
        })),
        employment: employment.map((e) => ({
          organization: e.organization,
          position: e.position,
          from: e.from,
          to: e.to,
          duration: e.duration || undefined,
        })),
      });

      await refreshUser();
      setSubmitted(true);
      toast("Onboarding form submitted successfully.", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  // ─── Success screen ───────────────────────────────────────────────────────

  if (submitted) {
    return (
      <PageWrapper>
        <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm p-8">
          <h1 className="text-2xl font-bold text-slate-900 mb-4">Onboarding Submitted</h1>
          <p className="text-slate-600 mb-6">
            Thank you for completing the onboarding form. A member of HR will review your submission and be in touch shortly.
          </p>
          <button
            type="button"
            onClick={() => navigate("/employee")}
            className="inline-flex items-center justify-center rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600"
          >
            Go to Dashboard
          </button>
        </div>
      </PageWrapper>
    );
  }

  // ─── Main form ────────────────────────────────────────────────────────────

  return (
    <PageWrapper>
      <div className="max-w-6xl mx-auto">
        <PageHeader title="Employee Onboarding" subtitle="Complete your onboarding details in a few quick steps" />

        <div className="mb-6 flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <span className="font-semibold">Step {step} of 3</span>
          <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full rounded-full bg-teal-500" style={{ width: `${(step / 3) * 100}%` }} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">{stepTitle}</h2>
          <form onSubmit={handleSubmit} className="space-y-6">

            {/* ── Step 1: Personal Details ── */}
            {step === 1 && (
              <div className="grid gap-6 md:grid-cols-2">
                {(
                  [
                    { label: "Full Name", field: "fullName", placeholder: "e.g. Muhammad Ali Khan" },
                    { label: "C.N.I.C.#", field: "cnic", placeholder: "e.g. 35202-1234567-1", sanitize: sanitizeCnic },
                    { label: "Date of Birth", field: "dob", type: "date", placeholder: "", max: new Date().toISOString().slice(0, 10) },
                    { label: "Age", field: "age", type: "number", placeholder: "e.g. 28" },
                    { label: "Father's / Husband's Name", field: "fatherHusbandName", placeholder: "e.g. Muhammad Aslam" },
                    { label: "Father's / Husband's Occupation", field: "parentOccupation", placeholder: "e.g. Businessman" },
                    { label: "Gender", field: "gender", type: "select" },
                    { label: "Blood Group", field: "bloodGroup", placeholder: "e.g. B+" },
                    { label: "Marital Status", field: "maritalStatus", type: "select" },
                    { label: "Religion", field: "religion", placeholder: "e.g. Islam" },
                    { label: "Nationality", field: "nationality", placeholder: "e.g. Pakistani" },
                    { label: "Contact Number", field: "contactNumber", type: "tel", placeholder: "e.g. +92 300 1234567", sanitize: sanitizePhone },
                    { label: "Email ID", field: "email", type: "email", placeholder: "e.g. ali@example.com" },
                    { label: "Emergency Contact Person", field: "emergencyContactName", placeholder: "e.g. Ahmed Khan" },
                    { label: "Emergency Relation", field: "emergencyContactRelation", placeholder: "e.g. Father" },
                    { label: "Emergency Contact Number", field: "emergencyContactNumber", type: "tel", placeholder: "e.g. +92 321 7654321", sanitize: sanitizePhone },
                  ] as Array<{
                    label: string;
                    field: keyof typeof personal;
                    type?: string;
                    placeholder?: string;
                    sanitize?: (v: string) => string;
                    max?: string;
                  }>
                ).map(({ label, field, type, placeholder, sanitize, max }) => {
                  const hasError = !!fieldErrors[field];
                  return (
                    <div key={field}>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        {label} <span className="text-red-400">*</span>
                      </label>
                      {type === "select" ? (
                        <select
                          value={personal[field]}
                          onChange={(e) => updatePersonal(field, e.target.value)}
                          className={hasError ? errInput : okInput}
                        >
                          {field === "gender" && GENDERS.map((o) => <option key={o}>{o}</option>)}
                          {field === "maritalStatus" && MARITAL_STATUSES.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input
                          type={type ?? "text"}
                          value={personal[field]}
                          placeholder={placeholder}
                          max={max}
                          onChange={(e) => updatePersonal(field, sanitize ? sanitize(e.target.value) : e.target.value)}
                          className={hasError ? errInput : okInput}
                        />
                      )}
                      {hasError && (
                        <p className="mt-1 text-xs text-red-500">{fieldErrors[field]}</p>
                      )}
                    </div>
                  );
                })}

                {/* Present Address */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Present Address <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    value={personal.presentAddress}
                    placeholder="e.g. House 12, Street 5, Gulberg III, Lahore"
                    onChange={(e) => updatePersonal("presentAddress", e.target.value)}
                    rows={3}
                    className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 ${
                      fieldErrors.presentAddress
                        ? "border-red-300 bg-red-50 focus:border-red-400 focus:ring-red-400/20"
                        : "border-slate-200 bg-slate-50 focus:border-teal-400 focus:ring-teal-500/30"
                    }`}
                  />
                  {fieldErrors.presentAddress && (
                    <p className="mt-1 text-xs text-red-500">{fieldErrors.presentAddress}</p>
                  )}
                </div>

                {/* Permanent Address */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Permanent Address <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    value={personal.permanentAddress}
                    placeholder="e.g. Village Chak 45, Tehsil Gujranwala"
                    onChange={(e) => updatePersonal("permanentAddress", e.target.value)}
                    rows={3}
                    className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 ${
                      fieldErrors.permanentAddress
                        ? "border-red-300 bg-red-50 focus:border-red-400 focus:ring-red-400/20"
                        : "border-slate-200 bg-slate-50 focus:border-teal-400 focus:ring-teal-500/30"
                    }`}
                  />
                  {fieldErrors.permanentAddress && (
                    <p className="mt-1 text-xs text-red-500">{fieldErrors.permanentAddress}</p>
                  )}
                </div>

                {stepErrors.length > 0 && (
                  <div className="md:col-span-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
                    <p className="text-sm text-red-600">{stepErrors[0]}</p>
                  </div>
                )}
              </div>
            )}

            {/* ── Step 2: Education & Employment ── */}
            {step === 2 && (
              <div className="space-y-8">

                {/* Education */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">Education History</h3>
                  <div className="space-y-4">
                    {education.map((entry, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-sm font-medium text-slate-700">Record {index + 1}</span>
                          <button
                            type="button"
                            onClick={() => removeEducation(index)}
                            disabled={education.length === 1}
                            className="rounded p-1 text-slate-400 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                          <label className="block text-sm text-slate-600">
                            Degree or Certificate <span className="text-red-400">*</span>
                            <input
                              value={entry.degree}
                              placeholder="e.g. Bachelor of Science"
                              onChange={(e) => updateEducation(index, "degree", e.target.value)}
                              className={fieldErrors[`edu_${index}_degree`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`edu_${index}_degree`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`edu_${index}_degree`]}</p>
                            )}
                          </label>
                          <label className="block text-sm text-slate-600">
                            Institution <span className="text-red-400">*</span>
                            <input
                              value={entry.institution}
                              placeholder="e.g. University of Punjab"
                              onChange={(e) => updateEducation(index, "institution", e.target.value)}
                              className={fieldErrors[`edu_${index}_institution`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`edu_${index}_institution`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`edu_${index}_institution`]}</p>
                            )}
                          </label>
                          <label className="block text-sm text-slate-600">
                            Specialization
                            <input
                              value={entry.specialization}
                              placeholder="e.g. Computer Science"
                              onChange={(e) => updateEducation(index, "specialization", e.target.value)}
                              className={cardInput}
                            />
                          </label>
                        </div>
                        <div className="mt-4 grid gap-4 md:grid-cols-3">
                          <label className="block text-sm text-slate-600">
                            From (year) <span className="text-red-400">*</span>
                            <input
                              type="text"
                              placeholder="e.g. 2018"
                              maxLength={4}
                              value={entry.from}
                              onChange={(e) => updateEducation(index, "from", sanitizeYear(e.target.value))}
                              className={fieldErrors[`edu_${index}_from`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`edu_${index}_from`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`edu_${index}_from`]}</p>
                            )}
                          </label>
                          <label className="block text-sm text-slate-600">
                            To (year) <span className="text-red-400">*</span>
                            <input
                              type="text"
                              placeholder="e.g. 2022"
                              maxLength={4}
                              value={entry.to}
                              onChange={(e) => updateEducation(index, "to", sanitizeYear(e.target.value))}
                              className={fieldErrors[`edu_${index}_to`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`edu_${index}_to`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`edu_${index}_to`]}</p>
                            )}
                          </label>
                          <label className="block text-sm text-slate-600">
                            % / GPA
                            <input
                              value={entry.gpa}
                              placeholder="e.g. 3.5"
                              onChange={(e) => updateEducation(index, "gpa", sanitizeGpa(e.target.value))}
                              className={fieldErrors[`edu_${index}_gpa`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`edu_${index}_gpa`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`edu_${index}_gpa`]}</p>
                            )}
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={addEducation}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                  >
                    <Plus size={14} /> Add Education
                  </button>
                </div>

                {/* Employment */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">Employment History</h3>
                  <div className="space-y-4">
                    {employment.map((entry, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-sm font-medium text-slate-700">Record {index + 1}</span>
                          <button
                            type="button"
                            onClick={() => removeEmployment(index)}
                            disabled={employment.length === 1}
                            className="rounded p-1 text-slate-400 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                          <label className="block text-sm text-slate-600">
                            Organization <span className="text-red-400">*</span>
                            <input
                              value={entry.organization}
                              placeholder="e.g. Tech Solutions Pvt Ltd"
                              onChange={(e) => updateEmployment(index, "organization", e.target.value)}
                              className={fieldErrors[`emp_${index}_organization`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`emp_${index}_organization`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`emp_${index}_organization`]}</p>
                            )}
                          </label>
                          <label className="block text-sm text-slate-600">
                            Position <span className="text-red-400">*</span>
                            <input
                              value={entry.position}
                              placeholder="e.g. Senior Developer"
                              onChange={(e) => updateEmployment(index, "position", e.target.value)}
                              className={fieldErrors[`emp_${index}_position`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`emp_${index}_position`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`emp_${index}_position`]}</p>
                            )}
                          </label>
                          <label className="block text-sm text-slate-600">
                            Duration
                            <input
                              value={entry.duration}
                              placeholder="e.g. 2 years"
                              onChange={(e) => updateEmployment(index, "duration", e.target.value)}
                              className={cardInput}
                            />
                          </label>
                        </div>
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <label className="block text-sm text-slate-600">
                            From (year) <span className="text-red-400">*</span>
                            <input
                              type="text"
                              placeholder="e.g. 2020"
                              maxLength={4}
                              value={entry.from}
                              onChange={(e) => updateEmployment(index, "from", sanitizeYear(e.target.value))}
                              className={fieldErrors[`emp_${index}_from`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`emp_${index}_from`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`emp_${index}_from`]}</p>
                            )}
                          </label>
                          <label className="block text-sm text-slate-600">
                            To (year) <span className="text-red-400">*</span>
                            <input
                              type="text"
                              placeholder="e.g. 2022"
                              maxLength={4}
                              value={entry.to}
                              onChange={(e) => updateEmployment(index, "to", sanitizeYear(e.target.value))}
                              className={fieldErrors[`emp_${index}_to`] ? cardErrInput : cardInput}
                            />
                            {fieldErrors[`emp_${index}_to`] && (
                              <p className="mt-1 text-xs text-red-500">{fieldErrors[`emp_${index}_to`]}</p>
                            )}
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={addEmployment}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                  >
                    <Plus size={14} /> Add Employment
                  </button>
                </div>

                {/* Declarations */}
                <div className="grid gap-6 md:grid-cols-2">
                  <label className="block text-sm text-slate-600">
                    May we inquire with your present employer?
                    <select
                      value={declarations.canContactEmployer}
                      onChange={(e) => setDeclarations((c) => ({ ...c, canContactEmployer: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option>Yes</option>
                      <option>No</option>
                    </select>
                  </label>
                  <label className="block text-sm text-slate-600">
                    Do you have a relative in this company?
                    <select
                      value={declarations.hasRelativeAtCompany}
                      onChange={(e) => setDeclarations((c) => ({ ...c, hasRelativeAtCompany: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option>No</option>
                      <option>Yes</option>
                    </select>
                  </label>
                  <label className="block text-sm text-slate-600 md:col-span-2">
                    Relative name and relationship
                    <input
                      value={declarations.relativeDetails}
                      placeholder="e.g. Usman Khan — Brother"
                      onChange={(e) => setDeclarations((c) => ({ ...c, relativeDetails: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>
                  <label className="block text-sm text-slate-600">
                    Do you have any medical condition?
                    <select
                      value={declarations.hasMedicalCondition}
                      onChange={(e) => setDeclarations((c) => ({ ...c, hasMedicalCondition: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option>No</option>
                      <option>Yes</option>
                    </select>
                  </label>
                  <label className="block text-sm text-slate-600">
                    Do you have any criminal conviction?
                    <select
                      value={declarations.hasCriminalRecord}
                      onChange={(e) => setDeclarations((c) => ({ ...c, hasCriminalRecord: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option>No</option>
                      <option>Yes</option>
                    </select>
                  </label>
                  <label className="block text-sm text-slate-600 md:col-span-2">
                    Medical condition or medication details
                    <textarea
                      value={declarations.medicalCondition}
                      placeholder="e.g. Diabetes — on insulin"
                      onChange={(e) => setDeclarations((c) => ({ ...c, medicalCondition: e.target.value }))}
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>
                  <label className="block text-sm text-slate-600 md:col-span-2">
                    Crime details
                    <textarea
                      value={declarations.criminalDetails}
                      placeholder="e.g. No criminal record"
                      onChange={(e) => setDeclarations((c) => ({ ...c, criminalDetails: e.target.value }))}
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>
                </div>

                {stepErrors.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3">
                    <p className="text-sm text-red-600">{stepErrors[0]}</p>
                  </div>
                )}
              </div>
            )}

            {/* ── Step 3: Review & Submit ── */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">Personal Summary</h3>
                    <p className="text-sm text-slate-600"><strong>Name:</strong> {personal.fullName || "—"}</p>
                    <p className="text-sm text-slate-600"><strong>CNIC:</strong> {personal.cnic || "—"}</p>
                    <p className="text-sm text-slate-600"><strong>DOB / Age:</strong> {personal.dob || "—"} / {personal.age || "—"}</p>
                    <p className="text-sm text-slate-600"><strong>Gender:</strong> {personal.gender}</p>
                    <p className="text-sm text-slate-600"><strong>Contact:</strong> {personal.contactNumber || "—"}</p>
                    <p className="text-sm text-slate-600"><strong>Email:</strong> {personal.email || "—"}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">Declarations</h3>
                    <p className="text-sm text-slate-600"><strong>Contact employer:</strong> {declarations.canContactEmployer}</p>
                    <p className="text-sm text-slate-600"><strong>Relative at company:</strong> {declarations.hasRelativeAtCompany}</p>
                    <p className="text-sm text-slate-600"><strong>Medical condition:</strong> {declarations.hasMedicalCondition}</p>
                    <p className="text-sm text-slate-600"><strong>Criminal record:</strong> {declarations.hasCriminalRecord}</p>
                  </div>
                </div>

                {/* ── Documents ── */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Documents <span className="text-red-400">*</span>
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        min. 2 required (profile photo + supporting doc)
                      </span>
                    </h3>
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-700">
                      {localDocs.filter((d) => d.file).length} / {localDocs.length} attached
                    </span>
                  </div>

                  <div className="space-y-2">
                    {localDocs.map((doc, index) => (
                      <div
                        key={doc.localId}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                      >
                        {/* Thumbnail / placeholder */}
                        <div className="shrink-0 w-8 h-8 rounded border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                          {doc.previewUrl ? (
                            <img
                              src={doc.previewUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : doc.file ? (
                            getLocalDocIcon(doc.file)
                          ) : (
                            <Upload size={12} className="text-slate-300" />
                          )}
                        </div>

                        {/* Label input */}
                        <input
                          value={doc.label}
                          placeholder="Document name"
                          onChange={(e) => updateLocalDoc(index, "label", e.target.value)}
                          className="flex-1 min-w-0 rounded border border-slate-200 px-2 py-1.5 text-xs text-slate-700 focus:border-teal-400 focus:outline-none"
                        />

                        {/* Type select */}
                        <select
                          value={doc.docType}
                          onChange={(e) => updateLocalDoc(index, "docType", e.target.value)}
                          className="shrink-0 rounded border border-slate-200 px-2 py-1.5 text-xs text-slate-700 focus:border-teal-400 focus:outline-none bg-white"
                        >
                          <option value="">— type —</option>
                          {DOC_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>

                        {/* Hidden file input per slot */}
                        <input
                          ref={(el) => { docInputRefs.current[index] = el; }}
                          type="file"
                          hidden
                          accept=".pdf,.jpg,.jpeg,.png,.docx,.doc"
                          onChange={(e) => handleLocalDocFile(index, e)}
                        />

                        {/* Choose / Change */}
                        <button
                          type="button"
                          onClick={() => docInputRefs.current[index]?.click()}
                          className="shrink-0 rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                        >
                          {doc.file ? "Change" : "Choose"}
                        </button>

                        {/* Remove slot */}
                        <button
                          type="button"
                          onClick={() => removeLocalDoc(index)}
                          disabled={localDocs.length <= 2}
                          className="shrink-0 text-slate-400 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-30"
                          title={localDocs.length <= 2 ? "Minimum 2 documents required" : "Remove"}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={addLocalDoc}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                  >
                    <Plus size={14} /> Add Document
                  </button>

                  {docError && (
                    <p className="mt-2 text-xs text-red-500">{docError}</p>
                  )}
                </div>

                {/* Certification */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <label className="flex items-center gap-3 text-sm text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={declarations.certify}
                      onChange={(e) => setDeclarations((c) => ({ ...c, certify: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    I certify that all information provided is true, correct, and complete to the best of my knowledge.
                  </label>
                </div>
              </div>
            )}

            {/* ── Navigation ── */}
            <div className="flex flex-wrap items-center gap-3 pt-4">
              <button
                type="button"
                onClick={previousStep}
                disabled={step === 1}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              {step < 3 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600 disabled:opacity-50"
                >
                  {isSubmitting ? "Submitting..." : "Submit Onboarding"}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate("/employee")}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </PageWrapper>
  );
}
