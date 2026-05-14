import {
  type ChangeEvent,
  type FormEvent,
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
  type OnboardingDocRecord,
} from "../../lib/api";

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

const GENDERS = ["Male", "Female", "Other"] as const;
const MARITAL_STATUSES = ["Single", "Married", "Widowed", "Divorced"] as const;
const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

function emptyEducation(): EducationEntry {
  return {
    degree: "",
    institution: "",
    from: "",
    to: "",
    gpa: "",
    specialization: "",
  };
}

function emptyEmployment(): EmploymentEntry {
  return { organization: "", position: "", from: "", to: "", duration: "" };
}

function getDocIcon(type: string) {
  const t = type.toLowerCase();
  if (t === "pdf" || t === "doc" || t === "docx")
    return <FileText size={16} className="text-slate-400 shrink-0" />;
  if (t === "jpg" || t === "jpeg" || t === "png" || t === "gif" || t === "webp")
    return <ImageIcon size={16} className="text-slate-400 shrink-0" />;
  return <File size={16} className="text-slate-400 shrink-0" />;
}

function formatBytes(bytes: string | null): string {
  if (!bytes) return "";
  const n = parseInt(bytes, 10);
  if (isNaN(n)) return bytes;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Onboarding() {
  const navigate = useNavigate();
  const toast = useToast();
  const { refreshUser } = useAuth();
  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const submittedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tempSessionId] = useState<string>(() => crypto.randomUUID());
  const [onboardingDocs, setOnboardingDocs] = useState<OnboardingDocRecord[]>(
    [],
  );

  const [personal, setPersonal] = useState({
    fullName: "",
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
    email: "",
    emergencyContactName: "",
    emergencyContactRelation: "",
    emergencyContactNumber: "",
    presentAddress: "",
    permanentAddress: "",
  });

  const [education, setEducation] = useState<EducationEntry[]>([
    emptyEducation(),
  ]);
  const [employment, setEmployment] = useState<EmploymentEntry[]>([
    emptyEmployment(),
  ]);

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

  // Clean up any uploaded docs if user navigates away without submitting
  const onboardingDocsRef = useRef(onboardingDocs);
  useEffect(() => {
    onboardingDocsRef.current = onboardingDocs;
  }, [onboardingDocs]);

  useEffect(() => {
    return () => {
      if (!submittedRef.current && onboardingDocsRef.current.length > 0) {
        void Promise.all(
          onboardingDocsRef.current.map((doc) =>
            onboardingApi.deleteDoc(doc.id),
          ),
        );
      }
    };
  }, []);

  const stepTitle =
    step === 1
      ? "Personal Details"
      : step === 2
        ? "Education & Employment"
        : "Review and Submit";

  function updatePersonal(field: keyof typeof personal, value: string) {
    setPersonal((current) => ({ ...current, [field]: value }));
  }

  function updateEducation(
    index: number,
    field: keyof EducationEntry,
    value: string,
  ) {
    setEducation((current) =>
      current.map((entry, idx) =>
        idx === index ? { ...entry, [field]: value } : entry,
      ),
    );
  }

  function updateEmployment(
    index: number,
    field: keyof EmploymentEntry,
    value: string,
  ) {
    setEmployment((current) =>
      current.map((entry, idx) =>
        idx === index ? { ...entry, [field]: value } : entry,
      ),
    );
  }

  function addEducation() {
    setEducation((prev) => [...prev, emptyEducation()]);
  }

  function removeEducation(index: number) {
    if (education.length <= 1) return;
    setEducation((prev) => prev.filter((_, i) => i !== index));
  }

  function addEmployment() {
    setEmployment((prev) => [...prev, emptyEmployment()]);
  }

  function removeEmployment(index: number) {
    if (employment.length <= 1) return;
    setEmployment((prev) => prev.filter((_, i) => i !== index));
  }

  function validateStep2(): string[] {
    const errors: string[] = [];
    const yearRe = /^\d{4}$/;
    education.forEach((e, i) => {
      if (!e.degree.trim())
        errors.push(`Education ${i + 1}: degree is required`);
      if (!e.institution.trim())
        errors.push(`Education ${i + 1}: institution is required`);
      if (!yearRe.test(e.from))
        errors.push(`Education ${i + 1}: "From" must be a 4-digit year`);
      if (!yearRe.test(e.to))
        errors.push(`Education ${i + 1}: "To" must be a 4-digit year`);
    });
    employment.forEach((e, i) => {
      if (!e.organization.trim())
        errors.push(`Employment ${i + 1}: organization is required`);
      if (!e.position.trim())
        errors.push(`Employment ${i + 1}: position is required`);
      if (!yearRe.test(e.from))
        errors.push(`Employment ${i + 1}: "From" must be a 4-digit year`);
      if (!yearRe.test(e.to))
        errors.push(`Employment ${i + 1}: "To" must be a 4-digit year`);
    });
    return errors;
  }

  function handleNextStep() {
    if (step === 2) {
      const errors = validateStep2();
      if (errors.length > 0) {
        setStepErrors(errors);
        return;
      }
    }
    setStepErrors([]);
    if (step < 3) setStep(step + 1);
  }

  function previousStep() {
    setStepErrors([]);
    if (step > 1) setStep(step - 1);
  }

  async function handleDocUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setIsUploading(true);
    try {
      const results = await Promise.all(
        files.map((file) => onboardingApi.uploadDoc(tempSessionId, file)),
      );
      setOnboardingDocs((prev) => [...prev, ...results]);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDeleteDoc(id: string) {
    try {
      await onboardingApi.deleteDoc(id);
      setOnboardingDocs((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!declarations.certify) {
      toast("Please certify the form before submitting.", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      await onboardingApi.submit({
        tempSessionId,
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
      submittedRef.current = true;
      await refreshUser();
      setSubmitted(true);
      toast("Onboarding form submitted successfully.", "success");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <PageWrapper>
        <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm p-8">
          <h1 className="text-2xl font-bold text-slate-900 mb-4">
            Onboarding Submitted
          </h1>
          <p className="text-slate-600 mb-6">
            Thank you for completing the onboarding form. A member of HR will
            review your submission and be in touch shortly.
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

  return (
    <PageWrapper>
      <div className="max-w-6xl mx-auto">
        <PageHeader
          title="Employee Onboarding"
          subtitle="Complete your onboarding details in a few quick steps"
        />

        <div className="mb-6 flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <span className="font-semibold">Step {step} of 3</span>
          <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-500"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">
            {stepTitle}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* ── Step 1: Personal Details ── */}
            {step === 1 && (
              <div className="grid gap-6 md:grid-cols-2">
                {[
                  {
                    label: "Full Name",
                    value: personal.fullName,
                    field: "fullName",
                  },
                  { label: "C.N.I.C.#", value: personal.cnic, field: "cnic" },
                  {
                    label: "Date of Birth",
                    value: personal.dob,
                    field: "dob",
                    type: "date",
                  },
                  {
                    label: "Age",
                    value: personal.age,
                    field: "age",
                    type: "number",
                  },
                  {
                    label: "Father's / Husband's Name",
                    value: personal.fatherHusbandName,
                    field: "fatherHusbandName",
                  },
                  {
                    label: "Father's/Husband's Occupation",
                    value: personal.parentOccupation,
                    field: "parentOccupation",
                  },
                  {
                    label: "Gender",
                    value: personal.gender,
                    field: "gender",
                    type: "select",
                  },
                  {
                    label: "Blood Group",
                    value: personal.bloodGroup,
                    field: "bloodGroup",
                  },
                  {
                    label: "Marital Status",
                    value: personal.maritalStatus,
                    field: "maritalStatus",
                    type: "select",
                  },
                  {
                    label: "Religion",
                    value: personal.religion,
                    field: "religion",
                  },
                  {
                    label: "Nationality",
                    value: personal.nationality,
                    field: "nationality",
                  },
                  {
                    label: "Contact Number",
                    value: personal.contactNumber,
                    field: "contactNumber",
                    type: "tel",
                  },
                  {
                    label: "Email ID",
                    value: personal.email,
                    field: "email",
                    type: "email",
                  },
                  {
                    label: "Emergency Contact Person",
                    value: personal.emergencyContactName,
                    field: "emergencyContactName",
                  },
                  {
                    label: "Emergency Relation",
                    value: personal.emergencyContactRelation,
                    field: "emergencyContactRelation",
                  },
                  {
                    label: "Emergency Contact Number",
                    value: personal.emergencyContactNumber,
                    field: "emergencyContactNumber",
                    type: "tel",
                  },
                ].map((input) => (
                  <div key={input.field}>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      {input.label}
                    </label>
                    {input.type === "select" ? (
                      <select
                        value={input.value}
                        onChange={(e) =>
                          updatePersonal(
                            input.field as keyof typeof personal,
                            e.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                      >
                        {input.field === "gender" &&
                          GENDERS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        {input.field === "maritalStatus" &&
                          MARITAL_STATUSES.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <input
                        type={input.type ?? "text"}
                        value={input.value}
                        onChange={(e) =>
                          updatePersonal(
                            input.field as keyof typeof personal,
                            e.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                      />
                    )}
                  </div>
                ))}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Present Address
                  </label>
                  <textarea
                    value={personal.presentAddress}
                    onChange={(e) =>
                      updatePersonal("presentAddress", e.target.value)
                    }
                    rows={3}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Permanent Address
                  </label>
                  <textarea
                    value={personal.permanentAddress}
                    onChange={(e) =>
                      updatePersonal("permanentAddress", e.target.value)
                    }
                    rows={3}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                </div>
              </div>
            )}

            {/* ── Step 2: Education & Employment ── */}
            {step === 2 && (
              <div className="space-y-8">
                {/* Education */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">
                    Education History
                  </h3>
                  <div className="space-y-4">
                    {education.map((entry, index) => (
                      <div
                        key={index}
                        className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-sm font-medium text-slate-700">
                            Record {index + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeEducation(index)}
                            disabled={education.length === 1}
                            className="rounded p-1 text-slate-400 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-30"
                            aria-label="Remove education record"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                          <label className="block text-sm text-slate-600">
                            Degree or Certificate
                            <input
                              value={entry.degree}
                              onChange={(e) =>
                                updateEducation(
                                  index,
                                  "degree",
                                  e.target.value,
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            Institution
                            <input
                              value={entry.institution}
                              onChange={(e) =>
                                updateEducation(
                                  index,
                                  "institution",
                                  e.target.value,
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            Specialization
                            <input
                              value={entry.specialization}
                              onChange={(e) =>
                                updateEducation(
                                  index,
                                  "specialization",
                                  e.target.value,
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                        </div>
                        <div className="mt-4 grid gap-4 md:grid-cols-3">
                          <label className="block text-sm text-slate-600">
                            From (year)
                            <input
                              type="text"
                              placeholder="YYYY"
                              maxLength={4}
                              value={entry.from}
                              onChange={(e) =>
                                updateEducation(index, "from", e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            To (year)
                            <input
                              type="text"
                              placeholder="YYYY"
                              maxLength={4}
                              value={entry.to}
                              onChange={(e) =>
                                updateEducation(index, "to", e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            % / GPA
                            <input
                              value={entry.gpa}
                              onChange={(e) =>
                                updateEducation(index, "gpa", e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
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
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">
                    Employment History
                  </h3>
                  <div className="space-y-4">
                    {employment.map((entry, index) => (
                      <div
                        key={index}
                        className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-sm font-medium text-slate-700">
                            Record {index + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeEmployment(index)}
                            disabled={employment.length === 1}
                            className="rounded p-1 text-slate-400 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-30"
                            aria-label="Remove employment record"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                          <label className="block text-sm text-slate-600">
                            Organization
                            <input
                              value={entry.organization}
                              onChange={(e) =>
                                updateEmployment(
                                  index,
                                  "organization",
                                  e.target.value,
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            Position
                            <input
                              value={entry.position}
                              onChange={(e) =>
                                updateEmployment(
                                  index,
                                  "position",
                                  e.target.value,
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            Duration
                            <input
                              value={entry.duration}
                              onChange={(e) =>
                                updateEmployment(
                                  index,
                                  "duration",
                                  e.target.value,
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                        </div>
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <label className="block text-sm text-slate-600">
                            From (year)
                            <input
                              type="text"
                              placeholder="YYYY"
                              maxLength={4}
                              value={entry.from}
                              onChange={(e) =>
                                updateEmployment(index, "from", e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            To (year)
                            <input
                              type="text"
                              placeholder="YYYY"
                              maxLength={4}
                              value={entry.to}
                              onChange={(e) =>
                                updateEmployment(index, "to", e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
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
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          canContactEmployer: e.target.value,
                        }))
                      }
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
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          hasRelativeAtCompany: e.target.value,
                        }))
                      }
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
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          relativeDetails: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>
                  <label className="block text-sm text-slate-600">
                    Do you have any medical condition?
                    <select
                      value={declarations.hasMedicalCondition}
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          hasMedicalCondition: e.target.value,
                        }))
                      }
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
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          hasCriminalRecord: e.target.value,
                        }))
                      }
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
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          medicalCondition: e.target.value,
                        }))
                      }
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>
                  <label className="block text-sm text-slate-600 md:col-span-2">
                    Crime details
                    <textarea
                      value={declarations.criminalDetails}
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          criminalDetails: e.target.value,
                        }))
                      }
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>
                </div>

                {/* Inline step errors */}
                {stepErrors.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
                    {stepErrors.map((err) => (
                      <li key={err} className="text-sm text-red-600">
                        {err}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* ── Step 3: Review & Submit ── */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">
                      Personal Summary
                    </h3>
                    <p className="text-sm text-slate-600">
                      <strong>Name:</strong> {personal.fullName || "—"}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>CNIC:</strong> {personal.cnic || "—"}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>DOB / Age:</strong> {personal.dob || "—"} /{" "}
                      {personal.age || "—"}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>Gender:</strong> {personal.gender}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>Contact:</strong>{" "}
                      {personal.contactNumber || "—"}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>Email:</strong> {personal.email || "—"}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">
                      Declarations
                    </h3>
                    <p className="text-sm text-slate-600">
                      <strong>Contact employer:</strong>{" "}
                      {declarations.canContactEmployer}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>Relative at company:</strong>{" "}
                      {declarations.hasRelativeAtCompany}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>Medical condition:</strong>{" "}
                      {declarations.hasMedicalCondition}
                    </p>
                    <p className="text-sm text-slate-600">
                      <strong>Criminal record:</strong>{" "}
                      {declarations.hasCriminalRecord}
                    </p>
                  </div>
                </div>

                {/* Documents upload */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                    Onboarding Documents
                    {onboardingDocs.length > 0 && (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-700">
                        {onboardingDocs.length} attached
                      </span>
                    )}
                  </h3>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    accept=".pdf,.jpg,.jpeg,.png,.docx"
                    onChange={handleDocUpload}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Upload size={14} />
                    {isUploading ? "Uploading..." : "Upload Documents"}
                  </button>
                  {onboardingDocs.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {onboardingDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
                        >
                          {getDocIcon(doc.type)}
                          <span className="flex-1 truncate text-sm text-slate-700">
                            {doc.name}
                          </span>
                          {doc.size && (
                            <span className="shrink-0 text-xs text-slate-400">
                              {formatBytes(doc.size)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="shrink-0 text-slate-400 hover:text-red-500"
                            aria-label="Remove document"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Certification */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <label className="flex items-center gap-3 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      checked={declarations.certify}
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          certify: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    I certify that all information provided is true, correct,
                    and complete to the best of my knowledge.
                  </label>
                </div>
              </div>
            )}

            {/* ── Navigation buttons ── */}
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
