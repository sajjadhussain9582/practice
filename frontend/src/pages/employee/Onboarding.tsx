import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageWrapper, PageHeader } from "../../components/ui";
import { useToast } from "../../components/Toast";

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

const initialEducation: EducationEntry[] = Array.from({ length: 5 }, () => ({
  degree: "",
  institution: "",
  from: "",
  to: "",
  gpa: "",
  specialization: "",
}));

const initialEmployment: EmploymentEntry[] = Array.from({ length: 5 }, () => ({
  organization: "",
  position: "",
  from: "",
  to: "",
  duration: "",
}));

export default function Onboarding() {
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const [education, setEducation] =
    useState<EducationEntry[]>(initialEducation);
  const [employment, setEmployment] =
    useState<EmploymentEntry[]>(initialEmployment);

  const [declarations, setDeclarations] = useState({
    canContactEmployer: "Yes",
    hasRelativeAtCompany: "No",
    relativeDetails: "",
    hasMedicalCondition: "No",
    medicalCondition: "",
    hasCriminalRecord: "No",
    criminalDetails: "",
    certify: false,
    signatureName: "",
  });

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

  function nextStep() {
    if (step < 3) setStep(step + 1);
  }

  function previousStep() {
    if (step > 1) setStep(step - 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!declarations.certify) {
      toast("Please certify the form before submitting.", "error");
      return;
    }
    if (!declarations.signatureName.trim()) {
      toast("Please enter your name for the signature placeholder.", "error");
      return;
    }

    setIsSubmitting(true);
    await new Promise((resolve) => setTimeout(resolve, 500));
    setIsSubmitting(false);
    setSubmitted(true);
    toast("Onboarding form submitted successfully.", "success");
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
            contact you shortly to complete the handwritten signature and any
            follow-up details.
          </p>
          <button
            type="button"
            onClick={() => navigate("/employee")}
            className="inline-flex items-center justify-center rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600"
          >
            Back to Dashboard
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
                    label: "Father’s / Husband’s Name",
                    value: personal.fatherHusbandName,
                    field: "fatherHusbandName",
                  },
                  {
                    label: "Father’s/Husband’s Occupation",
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

            {step === 2 && (
              <div className="space-y-8">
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
                        <div className="mb-3 text-sm font-medium text-slate-700">
                          Record {index + 1}
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                          <label className="block text-sm text-slate-600">
                            Degree or Certificate
                            <input
                              value={entry.degree}
                              onChange={(e) =>
                                updateEducation(index, "degree", e.target.value)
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
                            From
                            <input
                              type="month"
                              value={entry.from}
                              onChange={(e) =>
                                updateEducation(index, "from", e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            To
                            <input
                              type="month"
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
                </div>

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
                        <div className="mb-3 text-sm font-medium text-slate-700">
                          Record {index + 1}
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
                            From
                            <input
                              type="month"
                              value={entry.from}
                              onChange={(e) =>
                                updateEmployment(index, "from", e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                            />
                          </label>
                          <label className="block text-sm text-slate-600">
                            To
                            <input
                              type="month"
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
                </div>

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
              </div>
            )}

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
                      <strong>Contact:</strong> {personal.contactNumber || "—"}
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
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">
                    Signature Placeholder
                  </h3>
                  <p className="text-sm text-slate-600 mb-3">
                    This is a placeholder record. Your handwritten signature
                    will be collected later when the form is exported.
                  </p>
                  <label className="block text-sm text-slate-600">
                    Name for signature placeholder
                    <input
                      value={declarations.signatureName}
                      onChange={(e) =>
                        setDeclarations((current) => ({
                          ...current,
                          signatureName: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>
                </div>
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
                  onClick={nextStep}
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
