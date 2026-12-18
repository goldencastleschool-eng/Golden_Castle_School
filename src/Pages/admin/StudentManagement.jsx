import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FaArrowRight,
  FaLayerGroup,
  FaPrint,
  FaUserCheck,
  FaUserGraduate,
  FaUsers,
} from "react-icons/fa6";

import API from "../../api/axios.jsx";
import AdminDeleteModal from "../../components/common/AdminDeleteModal.jsx";
import AdminNotification from "../../components/common/AdminNotification.jsx";
import { TableSkeleton } from "../../components/common/Loading.jsx";
import PaginationControls from "../../components/common/PaginationControls.jsx";
import {
  ACADEMIC_TERMS,
  getVisibleTermsForSession,
  normalizeTermForSession,
} from "../../utils/academicTerms.js";
import { feeCategories, formatFeeCategory } from "../../utils/feeCategories.js";
import {
  getPrintBrandHeader,
  getPrintBrandStyles,
} from "../../utils/printBranding.js";

const initialStudentForm = {
  full_name: "",
  admission_no: "",
  class: "",
  class_record: "",
  current_session: "",
  admission_term: "",
  fee_category: "",
  discount_amount: "",
  discount_reason: "",
  gender: "",
  date_of_birth: "",
  guardian: {
    full_name: "",
    phone: "",
    email: "",
    address: "",
  },
  password: "",
};

const DEFAULT_SESSION_FILTER = "2025/2026";
const PAGE_SIZE = 15;

const normalizeClassName = (className = "") =>
  className.toString().trim().toLowerCase().replace(/\s+/g, "");

const escapeHtml = (value = "") =>
  value
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const isActiveStudent = (student) =>
  !student.status || student.status === "active";

const getAgeFromDateOfBirth = (dateOfBirth) => {
  if (!dateOfBirth) return "";

  const date = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";

  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  const birthdayHasPassed =
    today.getMonth() > date.getMonth() ||
    (today.getMonth() === date.getMonth() && today.getDate() >= date.getDate());

  if (!birthdayHasPassed) age -= 1;
  return age >= 0 ? age : "";
};

const getStudentFeeEnrollment = (student, session, term = "") => {
  const enrollments = Array.isArray(student.fee_enrollments)
    ? student.fee_enrollments
    : [];

  return enrollments.find(
    (enrollment) =>
      enrollment.session === session &&
      (!term || enrollment.term === term)
  );
};

const getTermIndex = (term = "") => {
  const termIndex = ACADEMIC_TERMS.indexOf(term);

  return termIndex === -1 ? -1 : termIndex;
};

const getLatestStudentFeeEnrollment = (student, session) => {
  const enrollments = Array.isArray(student.fee_enrollments)
    ? student.fee_enrollments
    : [];

  return enrollments
    .filter((enrollment) => enrollment.session === session)
    .sort(
      (firstEnrollment, secondEnrollment) =>
        getTermIndex(secondEnrollment.term) - getTermIndex(firstEnrollment.term)
    )[0];
};

const getPreferredStudentFeeEnrollment = (
  student,
  session,
  preferredTerm = ""
) =>
  (preferredTerm && getStudentFeeEnrollment(student, session, preferredTerm)) ||
  getLatestStudentFeeEnrollment(student, session) ||
  {};

function StudentManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [activeSession, setActiveSession] = useState("");
  const [registrationSessions, setRegistrationSessions] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [studentForm, setStudentForm] = useState(initialStudentForm);
  const [editingStudentId, setEditingStudentId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [studentPage, setStudentPage] = useState(1);
  const [studentViewSessionFilter, setStudentViewSessionFilter] = useState(
    DEFAULT_SESSION_FILTER
  );
  const [studentViewTermFilter, setStudentViewTermFilter] = useState("");
  const [studentViewClassId, setStudentViewClassId] = useState("");
  const [viewedClassRoster, setViewedClassRoster] = useState([]);
  const [studentNameSort, setStudentNameSort] = useState("az");
  const [status, setStatus] = useState({ type: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [passwordResetTargetId, setPasswordResetTargetId] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);
  const [registrationApplication, setRegistrationApplication] = useState(null);
  const applicationId = searchParams.get("applicationId");

  const fetchStudents = async () => {
    try {
      setLoadingStudents(true);
      const [studentsResponse, classesResponse, sessionsResponse] = await Promise.all([
        API.get("/students"),
        API.get("/classes"),
        API.get("/academic-sessions"),
      ]);
      setStudents(studentsResponse.data || []);
      setClasses(classesResponse.data || []);
      const configuredSession = sessionsResponse.data?.active_session || "";
      setActiveSession(configuredSession);
      setRegistrationSessions(sessionsResponse.data?.sessions || []);
      if (configuredSession) {
        setStudentForm((currentForm) =>
          currentForm.current_session
            ? currentForm
            : { ...currentForm, current_session: configuredSession }
        );
        setStudentViewSessionFilter((currentSession) =>
          currentSession === DEFAULT_SESSION_FILTER
            ? configuredSession
            : currentSession
        );
      }
    } catch (error) {
      setStatus({
        type: "error",
        message: error.response?.data?.message || "Unable to load students.",
      });
    } finally {
      setLoadingStudents(false);
    }
  };

  useEffect(() => {
    fetchStudents();
  }, []);

  useEffect(() => {
    if (!applicationId) {
      setRegistrationApplication(null);
      return;
    }

    API.get(`/admission-applications/${applicationId}/registration`)
      .then((response) => {
        const application = response.data;
        const feeCategory = {
          regular: "new",
          vip: "vip",
          scholarship: "scholarship",
        }[application.admission_category || "regular"];
        setRegistrationApplication(application);
        setEditingStudentId("");
        setStudentForm({
          ...initialStudentForm,
          full_name: application.full_name || "",
          gender: application.gender || "",
          date_of_birth: application.date_of_birth?.slice(0, 10) || "",
          guardian: {
            full_name: application.parent_name || "",
            phone: application.parent_phone || "",
            email: application.parent_email || "",
            address: application.address || "",
          },
          current_session: application.applying_session || "",
          class: application.preferred_class?.name || "",
          class_record: application.preferred_class?._id || "",
          fee_category: feeCategory,
        });
      })
      .catch((error) => {
        setStatus({
          type: "error",
          message: error.response?.data?.message || "Unable to load the approved application.",
        });
        setSearchParams({});
      });
  }, [applicationId, setSearchParams]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    if (name === "current_session") {
      setStudentForm((currentForm) => ({
        ...currentForm,
        current_session: value,
        class: "",
        class_record: "",
        admission_term: normalizeTermForSession(
          currentForm.admission_term,
          value
        ),
      }));
      return;
    }

    if (name === "class_record") {
      const selectedClass = classes.find((classRecord) => classRecord._id === value);

      setStudentForm((currentForm) => ({
        ...currentForm,
        class_record: value,
        class: selectedClass?.name || "",
        current_session: selectedClass?.session || currentForm.current_session,
      }));
      return;
    }

    if (name === "admission_term" && editingStudentId) {
      const editedStudent = students.find(
        (student) => student._id === editingStudentId
      );
      const termEnrollment = getStudentFeeEnrollment(
        editedStudent,
        studentForm.current_session,
        value
      );

      setStudentForm((currentForm) => ({
        ...currentForm,
        admission_term: value,
        fee_category: termEnrollment?.fee_category || "",
        discount_amount: termEnrollment?.discount_amount?.toString() || "",
        discount_reason: termEnrollment?.discount_reason || "",
      }));
      return;
    }

    if (name === "fee_category" && value !== "discounted") {
      setStudentForm((currentForm) => ({
        ...currentForm,
        fee_category: value,
        discount_amount: "",
        discount_reason: "",
      }));
      return;
    }

    setStudentForm((currentForm) => ({
      ...currentForm,
      [name]: value,
    }));
  };

  const handleGuardianChange = (event) => {
    const { name, value } = event.target;
    setStudentForm((currentForm) => ({
      ...currentForm,
      guardian: {
        ...currentForm.guardian,
        [name]: value,
      },
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setStatus({ type: "", message: "" });

    try {
      let savedStudent = null;

      if (editingStudentId) {
        const payload = { ...studentForm };

        if (!payload.password) {
          delete payload.password;
        }

        const response = await API.put(`/students/${editingStudentId}`, payload);
        savedStudent = response.data;
      } else if (registrationApplication) {
        const response = await API.post(
          `/admission-applications/${registrationApplication._id}/convert`,
          {
            class_record: studentForm.class_record,
            password: studentForm.password,
            admission_term: studentForm.admission_term,
            date_of_birth: studentForm.date_of_birth,
            guardian: studentForm.guardian,
          }
        );
        savedStudent = response.data.student;
      } else {
        const response = await API.post("/students", studentForm);
        savedStudent = response.data;
      }

      setStudentForm(initialStudentForm);
      setEditingStudentId("");
      setRegistrationApplication(null);
      setSearchParams({});
      setStatus({
        type: "success",
        message: editingStudentId
          ? "Student updated successfully."
          : registrationApplication
            ? `Student account created successfully: ${savedStudent?.admission_no}.`
            : "Student account created successfully.",
      });
      if (savedStudent?._id) {
        setStudents((currentStudents) => {
          const existingStudent = currentStudents.some(
            (student) => student._id === savedStudent._id
          );

          if (existingStudent) {
            return currentStudents.map((student) =>
              student._id === savedStudent._id ? savedStudent : student
            );
          }

          return [savedStudent, ...currentStudents];
        });
      }
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error.response?.data?.message ||
          error.response?.data?.error ||
          "Unable to create student.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (student) => {
    const matchingClassRecord = classes.find(
      (classRecord) =>
        classRecord.name === student.class &&
        classRecord.session === student.current_session
    );
    const currentEnrollment = getPreferredStudentFeeEnrollment(
      student,
      student.current_session,
      studentViewTermFilter
    );

    setEditingStudentId(student._id);
    setStudentForm({
      full_name: student.full_name || "",
      admission_no: student.admission_no || "",
      class: student.class || "",
      class_record:
        student.class_record?._id ||
        student.class_record ||
        matchingClassRecord?._id ||
        "",
      current_session: student.current_session || "",
      admission_term: currentEnrollment.term || "",
      fee_category: currentEnrollment.fee_category || "",
      discount_amount: currentEnrollment.discount_amount?.toString() || "",
      discount_reason: currentEnrollment.discount_reason || "",
      gender: student.gender || "",
      date_of_birth: student.date_of_birth?.slice(0, 10) || "",
      guardian: {
        full_name: student.guardian?.full_name || "",
        phone: student.guardian?.phone || "",
        email: student.guardian?.email || "",
        address: student.guardian?.address || "",
      },
      password: "",
    });
    setStatus({ type: "", message: "" });
  };

  const handleCancelEdit = () => {
    setEditingStudentId("");
    setStudentForm(initialStudentForm);
  };

  const handleDeleteRequest = (student) => {
    setDeleteTarget(student);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget?._id) {
      return;
    }

    setDeleting(true);
    try {
      await API.delete(`/students/${deleteTarget._id}`);
      setStatus({
        type: "success",
        message: "Student deleted successfully.",
      });
      setDeleteTarget(null);
      setStudents((currentStudents) =>
        currentStudents.filter((student) => student._id !== deleteTarget._id)
      );
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error.response?.data?.message ||
          error.response?.data?.error ||
          "Unable to delete student.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handlePasswordReset = async (studentId) => {
    setPasswordResetTargetId(studentId);
    setResettingPassword(true);
    setStatus({ type: "", message: "" });

    try {
      await API.put(`/students/${studentId}/reset-password`);
      setStatus({
        type: "success",
        message: "Student password reset to original registration password.",
      });
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error.response?.data?.message ||
          error.response?.data?.error ||
          "Unable to reset student password.",
      });
    } finally {
      setResettingPassword(false);
      setPasswordResetTargetId("");
    }
  };

  const inputClass =
    "w-full rounded-lg border border-primary/10 bg-primary/5 px-5 py-4 text-primary outline-none transition-all duration-300 placeholder:text-primary/40 focus:border-button focus:ring-2 focus:ring-button/20";

  const registrationSessionOptions = useMemo(
    () =>
      [...new Set([
        ...registrationSessions,
        ...classes.map((classRecord) => classRecord.session).filter(Boolean),
      ])].sort().reverse(),
    [classes, registrationSessions]
  );

  useEffect(() => {
    setStudentPage(1);
  }, [studentSearch, students.length]);

  const filteredStudentRecords = (() => {
    const searchValue = studentSearch.trim().toLowerCase();

    if (!searchValue) {
      return students;
    }

    return students.filter((student) => {
      const searchableText = [
        student.full_name,
        student.admission_no,
        student.class,
        student.current_session,
        getLatestStudentFeeEnrollment(student, student.current_session)?.term,
        getLatestStudentFeeEnrollment(student, student.current_session)
          ?.fee_category,
        student.gender,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchableText.includes(searchValue);
    });
  })();

  const visibleStudentPage = Math.min(
    studentPage,
    Math.max(1, Math.ceil(filteredStudentRecords.length / PAGE_SIZE))
  );
  const displayedStudents = filteredStudentRecords.slice(
    (visibleStudentPage - 1) * PAGE_SIZE,
    visibleStudentPage * PAGE_SIZE
  );

  const sessionOptions = useMemo(() => {
    return [
      ...new Set([
        DEFAULT_SESSION_FILTER,
        ...classes.map((classRecord) => classRecord.session).filter(Boolean),
        ...students.map((student) => student.current_session).filter(Boolean),
      ]),
    ].sort();
  }, [classes, students]);

  const studentViewClasses = useMemo(() => {
    return classes.filter(
      (classRecord) => classRecord.session === studentViewSessionFilter
    );
  }, [classes, studentViewSessionFilter]);

  const selectedViewClass = useMemo(() => {
    return classes.find(
      (classRecord) =>
        classRecord._id === studentViewClassId &&
        classRecord.session === studentViewSessionFilter
    );
  }, [classes, studentViewClassId, studentViewSessionFilter]);

  useEffect(() => {
    if (!selectedViewClass || !studentViewTermFilter) {
      setViewedClassRoster([]);
      return undefined;
    }

    let active = true;
    API.get(`/classes/${selectedViewClass._id}/students`, {
      params: { session: selectedViewClass.session, term: studentViewTermFilter },
    })
      .then((response) => {
        if (active) setViewedClassRoster(response.data?.students || []);
      })
      .catch((error) => {
        if (active) {
          setViewedClassRoster([]);
          setStatus({
            type: "error",
            message: error.response?.data?.message || "Unable to load the class roster.",
          });
        }
      });

    return () => { active = false; };
  }, [selectedViewClass, studentViewTermFilter]);

  const viewedClassStudents = viewedClassRoster;

  const sortedViewedClassStudents = useMemo(() => {
    return [...viewedClassStudents].sort((firstStudent, secondStudent) => {
      const firstName = (firstStudent.full_name || "").toLowerCase();
      const secondName = (secondStudent.full_name || "").toLowerCase();

      return studentNameSort === "za"
        ? secondName.localeCompare(firstName)
        : firstName.localeCompare(secondName);
    });
  }, [studentNameSort, viewedClassStudents]);

  const handleStudentViewSessionChange = (event) => {
    const nextSession = event.target.value;
    setStudentViewSessionFilter(nextSession);
    setStudentViewTermFilter((currentTerm) =>
      normalizeTermForSession(currentTerm, nextSession)
    );
    setStudentViewClassId("");
  };

  const handlePrintViewedStudents = () => {
    if (!selectedViewClass) {
      setStatus({
        type: "error",
        message: "Select a session and class before printing the student register.",
      });
      return;
    }

    const printWindow = window.open("", "_blank", "width=1100,height=800");

    if (!printWindow) {
      setStatus({
        type: "error",
        message: "Unable to open the print window. Allow popups and try again.",
      });
      return;
    }

    const studentRows = sortedViewedClassStudents
      .map((student, index) => {
        const enrollment = getPreferredStudentFeeEnrollment(
          student,
          selectedViewClass.session,
          studentViewTermFilter
        );
        const feeCategory = enrollment?.fee_category
          ? formatFeeCategory(enrollment.fee_category)
          : "Not set";

        return `<tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(student.full_name)}</td>
          <td>${escapeHtml(student.admission_no)}</td>
          <td>${escapeHtml(student.gender || "Not set")}</td>
          <td>${escapeHtml(feeCategory)}</td>
        </tr>`;
      })
      .join("");

    printWindow.document.write(`
      <html>
        <head>
          <title>${escapeHtml(selectedViewClass.name.toUpperCase())} Student Register</title>
          <style>
            ${getPrintBrandStyles()}
            body { font-family: Arial, sans-serif; color: #111; padding: 24px; }
            h1 { margin: 0 0 6px; font-size: 24px; }
            p { margin: 0 0 14px; color: #555; }
            table { width: 100%; border-collapse: collapse; margin-top: 18px; }
            th, td { border: 1px solid #ddd; padding: 9px; text-align: left; font-size: 13px; }
            th { background: #f2f2f2; }
          </style>
        </head>
        <body>
          ${getPrintBrandHeader({
            title: "Student Register",
            subtitle: `${selectedViewClass.name.toUpperCase()} - ${selectedViewClass.session}${studentViewTermFilter ? ` - ${studentViewTermFilter}` : ""}`,
          })}
          <h1>${escapeHtml(selectedViewClass.name.toUpperCase())} Student Register</h1>
          <p>Session: ${escapeHtml(selectedViewClass.session)}${studentViewTermFilter ? ` | Term: ${escapeHtml(studentViewTermFilter)}` : ""} | Active students: ${sortedViewedClassStudents.length}</p>
          <table>
            <thead><tr><th>S/N</th><th>Student</th><th>Admission No.</th><th>Gender</th><th>Fee Category</th></tr></thead>
            <tbody>${studentRows || '<tr><td colspan="5">No active students found.</td></tr>'}</tbody>
          </table>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 250);
  };

  const availableClasses = classes.filter(
    (classRecord) => classRecord.session === studentForm.current_session
  );
  return (
    <div className="px-6 py-8 lg:px-10">
      <AdminNotification
        status={status}
        onDismiss={() => setStatus({ type: "", message: "" })}
      />
      <AdminDeleteModal
        open={Boolean(deleteTarget)}
        title="Delete Student"
        message="This action will permanently remove this student account and all result records linked to the student."
        details={
          deleteTarget
            ? `${deleteTarget.full_name} - ${deleteTarget.admission_no}`
            : ""
        }
        confirmLabel="Delete Student"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />

      <div className="mb-8">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-lg bg-button text-xl text-secondary">
          <FaUserGraduate />
        </div>
        <h2 className="text-3xl font-extrabold text-secondary">
          Student Management
        </h2>
        <p className="mt-3 max-w-2xl text-secondary/75">
          Create student portal accounts and keep admission records easy to
          scan.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 ">
        <form
          onSubmit={handleSubmit}
          className="rounded-lg bg-secondary p-6 shadow-lg"
        >
          <h3 className="text-3xl font-extrabold text-primary">
            {editingStudentId
              ? "Edit Student"
              : registrationApplication
                ? "Register Approved Applicant"
                : "Register Student"}
          </h3>
          {registrationApplication && (
            <div className="mt-4 rounded-lg border border-button/30 bg-button/10 p-4 text-primary">
              <p className="font-bold">
                Registering from approved application {registrationApplication.application_reference}.
              </p>
              <p className="mt-1 text-sm text-primary/75">
                Fee category is based on the approved application. {registrationApplication.boarding_requested ? "Boarding was requested and still requires separate approval in Boarding Management." : ""}
              </p>
            </div>
          )}
          <p className="mt-3 text-primary/70">
            The password is stored securely by the backend.
          </p>

          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
            <input
              className={inputClass}
              name="full_name"
              value={studentForm.full_name}
              onChange={handleChange}
              placeholder="Full name"
              required
            />
            <input
              className={inputClass}
              name="date_of_birth"
              type="date"
              value={studentForm.date_of_birth}
              onChange={handleChange}
              max={new Date().toISOString().slice(0, 10)}
              required
            />
            <div className="rounded-lg border border-primary/10 bg-primary/5 px-5 py-4 text-primary">
              <p className="text-sm font-semibold text-primary/60">Current age</p>
              <p className="mt-1 font-extrabold">
                {studentForm.date_of_birth
                  ? `${getAgeFromDateOfBirth(studentForm.date_of_birth)} years`
                  : "Enter date of birth"}
              </p>
            </div>
            <input
              className={inputClass}
              name="admission_no"
              value={studentForm.admission_no}
              onChange={handleChange}
              placeholder={
                editingStudentId
                  ? "Admission number"
                  : "Generated automatically after registration"
              }
              readOnly
              aria-readonly="true"
            />
            <select
              className={inputClass}
              name="current_session"
              value={studentForm.current_session}
              onChange={handleChange}
              required
            >
              <option value="">Select registration session</option>
              {registrationSessionOptions.map((session) => (
                <option key={session} value={session}>
                  {session}
                  {session === activeSession ? " — Current session" : ""}
                </option>
              ))}
            </select>
            <input
              className={inputClass}
              name="full_name"
              value={studentForm.guardian.full_name}
              onChange={handleGuardianChange}
              placeholder="Parent or guardian full name"
              required
            />
            <input
              className={inputClass}
              name="phone"
              type="tel"
              value={studentForm.guardian.phone}
              onChange={handleGuardianChange}
              placeholder="Parent or guardian phone number"
              required
            />
            <input
              className={inputClass}
              name="email"
              type="email"
              value={studentForm.guardian.email}
              onChange={handleGuardianChange}
              placeholder="Parent or guardian email (optional)"
            />
            <textarea
              className={`${inputClass} min-h-24 md:col-span-2`}
              name="address"
              value={studentForm.guardian.address}
              onChange={handleGuardianChange}
              placeholder="Home address"
              required
            />
            <select
              className={inputClass}
              name="class_record"
              value={studentForm.class_record}
              onChange={handleChange}
              disabled={!studentForm.current_session}
              required
            >
              <option value="">
                {studentForm.current_session
                  ? "Select class"
                  : "Enter session first"}
              </option>
              {availableClasses.map((classRecord) => (
                <option key={classRecord._id} value={classRecord._id}>
                  {classRecord.name.toUpperCase()}
                </option>
              ))}
            </select>
            {studentForm.current_session && availableClasses.length === 0 && (
              <p className="text-sm font-semibold text-primary/60 md:col-span-2">
                No class has been created for this session yet.
              </p>
            )}
            <select
              className={inputClass}
              name="gender"
              value={studentForm.gender}
              onChange={handleChange}
            >
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
            <select
              className={inputClass}
              name="admission_term"
              value={studentForm.admission_term}
              onChange={handleChange}
              required
            >
              <option value="">Select admission term</option>
              {getVisibleTermsForSession(studentForm.current_session).map((term) => (
                <option key={term} value={term}>
                  {term}
                </option>
              ))}
            </select>
            <select
              className={inputClass}
              name="fee_category"
              value={studentForm.fee_category}
              onChange={handleChange}
              disabled={Boolean(registrationApplication)}
              required
            >
              <option value="">Select student fee category</option>
              {feeCategories.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
            {studentForm.fee_category === "discounted" && (
              <>
                <input
                  className={inputClass}
                  name="discount_amount"
                  type="number"
                  min="0"
                  value={studentForm.discount_amount}
                  onChange={handleChange}
                  placeholder="Discount amount"
                  required
                />
                <input
                  className={inputClass}
                  name="discount_reason"
                  value={studentForm.discount_reason}
                  onChange={handleChange}
                  placeholder="Discount reason"
                />
              </>
            )}
            <input
              className={inputClass}
              name="password"
              type="password"
              value={studentForm.password}
              onChange={handleChange}
              placeholder="Student password"
              required={!editingStudentId}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-7 flex w-full cursor-pointer items-center justify-center gap-3 rounded-lg bg-button px-5 py-4 font-bold text-secondary shadow-md transition-all duration-300 hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting
              ? editingStudentId
                ? "Saving student..."
                : "Creating student..."
              : editingStudentId
                ? "Save Changes"
                : registrationApplication
                  ? "Register Approved Student"
                  : "Create Student"}
            {!submitting && <FaArrowRight />}
          </button>

          {editingStudentId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="mt-4 w-full rounded-lg bg-primary/10 px-5 py-4 font-bold text-primary transition-all duration-300 hover:bg-primary hover:text-secondary"
            >
              Cancel Edit
            </button>
          )}
          {registrationApplication && (
            <button
              type="button"
              onClick={() => {
                setRegistrationApplication(null);
                setStudentForm(initialStudentForm);
                setSearchParams({});
              }}
              className="mt-3 w-full rounded-lg bg-primary/10 px-5 py-4 font-bold text-primary"
            >
              Cancel application registration
            </button>
          )}
        </form>

        <section className="rounded-lg bg-secondary p-6 shadow-lg">
          <div className="mb-6 flex flex-col gap-4 rounded-lg bg-secondary p-6 shadow-lg">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
              <p className="text-sm font-bold uppercase text-button">
                Student Filters
              </p>
              <h3 className="text-3xl font-extrabold text-primary">
                View Students
              </h3>
              <p className="mt-2 text-primary/70">
                Select a session and class to view active students in that
                class.
              </p>
              </div>
              <button
                type="button"
                onClick={handlePrintViewedStudents}
                disabled={!selectedViewClass || !studentViewTermFilter || loadingStudents}
                className="inline-flex items-center gap-2 rounded-lg bg-button px-4 py-3 text-sm font-bold text-secondary shadow-md transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FaPrint />
                Print students
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <select
                className="w-full rounded-lg border border-primary/10 bg-primary/5 px-5 py-4 text-primary outline-none transition-all duration-300 focus:border-button focus:ring-2 focus:ring-button/20"
                value={studentViewSessionFilter}
                onChange={handleStudentViewSessionChange}
              >
                {sessionOptions.map((session) => (
                  <option key={session} value={session}>
                    {session}
                  </option>
                ))}
              </select>

              <select
                className="w-full rounded-lg border border-primary/10 bg-primary/5 px-5 py-4 text-primary outline-none transition-all duration-300 focus:border-button focus:ring-2 focus:ring-button/20"
                value={studentViewTermFilter}
              onChange={(event) => setStudentViewTermFilter(event.target.value)}
            >
              <option value="">Select term</option>
              {getVisibleTermsForSession(studentViewSessionFilter).map((term) => (
                <option key={term} value={term}>
                  {term}
                </option>
              ))}
              </select>

              <select
                className="w-full rounded-lg border border-primary/10 bg-primary/5 px-5 py-4 text-primary outline-none transition-all duration-300 focus:border-button focus:ring-2 focus:ring-button/20"
                value={studentViewClassId}
                onChange={(event) => setStudentViewClassId(event.target.value)}
              >
                <option value="">Choose class</option>
                {studentViewClasses.map((classRecord) => (
                  <option key={classRecord._id} value={classRecord._id}>
                    {classRecord.name.toUpperCase()}
                  </option>
                ))}
              </select>

              <select
                className="w-full rounded-lg border border-primary/10 bg-primary/5 px-5 py-4 text-primary outline-none transition-all duration-300 focus:border-button focus:ring-2 focus:ring-button/20"
                value={studentNameSort}
                onChange={(event) => setStudentNameSort(event.target.value)}
              >
                <option value="az">Name A-Z</option>
                <option value="za">Name Z-A</option>
              </select>
            </div>
          </div>

          {studentViewSessionFilter && studentViewClasses.length === 0 && (
            <div className="mb-6 rounded-lg border border-primary/10 bg-primary/5 p-6 text-primary/70">
              No class has been created for {studentViewSessionFilter} yet.
            </div>
          )}

          <div className="mb-6 rounded-lg bg-primary/5 p-5">
            <p className="text-sm font-semibold text-primary/50">
              Active Students in Selected Class
            </p>
            <p className="mt-3 text-3xl font-extrabold text-primary">
              {selectedViewClass ? sortedViewedClassStudents.length : "0"}
            </p>
          </div>

          <div className="overflow-x-auto rounded-lg border border-primary/10">
            <table className="w-full min-w-[960px] text-left">
              <thead className="bg-primary/10 text-primary">
                <tr>
                  <th className="px-5 py-4 font-bold">S/N</th>
                  <th className="px-5 py-4 font-bold">Student</th>
                  <th className="px-5 py-4 font-bold">Admission No.</th>
                  <th className="px-5 py-4 font-bold">Class</th>
                  <th className="px-5 py-4 font-bold">Session</th>
                  <th className="px-5 py-4 font-bold">Fee Category</th>
                  <th className="px-5 py-4 font-bold">Gender</th>
                  <th className="px-5 py-4 font-bold">Password</th>
                  <th className="px-5 py-4 font-bold">Reset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-primary/10">
                {loadingStudents ? (
                  <TableSkeleton columns={9} />
                ) : !selectedViewClass ? (
                  <tr>
                    <td className="px-5 py-6 text-primary/70" colSpan="9">
                      Select a session and class to view students.
                    </td>
                  </tr>
                ) : sortedViewedClassStudents.length === 0 ? (
                  <tr>
                    <td className="px-5 py-6 text-primary/70" colSpan="9">
                      No active student found in this class.
                    </td>
                  </tr>
                ) : (
                  sortedViewedClassStudents.map((student, index) => (
                    <tr
                      key={student._id}
                      className="text-primary/80 transition duration-300 hover:bg-primary/5"
                    >
                      <td className="px-5 py-4 font-bold text-primary">
                        {index + 1}
                      </td>
                      <td className="px-5 py-4 font-semibold text-primary">
                        {student.full_name}
                      </td>
                      <td className="px-5 py-4">{student.admission_no}</td>
                      <td className="px-5 py-4">{student.class}</td>
                      <td className="px-5 py-4">
                        {student.current_session || "Not set"}
                      </td>
                      <td className="px-5 py-4">
                        {(() => {
                          const enrollment = getPreferredStudentFeeEnrollment(
                            student,
                            student.current_session,
                            studentViewTermFilter
                          );

                          return enrollment
                            ? `${formatFeeCategory(enrollment.fee_category)} - ${enrollment.term}${
                                Number(enrollment.discount_amount || 0) > 0
                                  ? ` (${new Intl.NumberFormat("en-NG", {
                                      style: "currency",
                                      currency: "NGN",
                                      maximumFractionDigits: 0,
                                    }).format(enrollment.discount_amount)} discount)`
                                  : ""
                              }`
                            : "Not set";
                        })()}
                      </td>
                      <td className="px-5 py-4">{student.gender || "Not set"}</td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-primary/10 px-4 py-2 text-sm font-bold text-primary/70">
                          Protected
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => handlePasswordReset(student._id)}
                          disabled={
                            resettingPassword &&
                            passwordResetTargetId === student._id
                          }
                          className="rounded-xl bg-button px-4 py-2 text-sm font-bold text-secondary disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {resettingPassword && passwordResetTargetId === student._id
                            ? "Resetting..."
                            : "Reset to Original"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg bg-secondary p-6 shadow-lg">
          <div className="mb-5">
              <h3 className="text-3xl font-extrabold text-primary">
                Student Records
              </h3>
              <p className="mt-2 text-primary/70">
                Showing 15 records per page. Use search
                to find any student.
              </p>
          </div>

          <div className="mb-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-[320px_auto] lg:items-end">
            <input
              value={studentSearch}
              onChange={(event) => setStudentSearch(event.target.value)}
              placeholder="Search students"
              className="w-full rounded-lg border border-primary/10 bg-primary/5 px-5 py-3 text-primary outline-none transition-all duration-300 placeholder:text-primary/40 focus:border-button focus:ring-2 focus:ring-button/20"
            />

            <button
              onClick={fetchStudents}
              className="flex cursor-pointer items-center justify-center gap-3 rounded-lg bg-button px-5 py-3 font-semibold text-secondary shadow-lg transition-all duration-300 hover:scale-105"
            >
              Refresh
              <FaArrowRight />
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-primary/10">
            <table className="w-full min-w-[860px] text-left">
              <thead className="bg-primary/10 text-primary">
                <tr>
                  <th className="px-5 py-4 font-bold">S/N</th>
                  <th className="px-5 py-4 font-bold">Student</th>
                  <th className="px-5 py-4 font-bold">Admission No.</th>
                  <th className="px-5 py-4 font-bold">Class</th>
                  <th className="px-5 py-4 font-bold">Session</th>
                  <th className="px-5 py-4 font-bold">Fee Category</th>
                  <th className="px-5 py-4 font-bold">Gender</th>
                  <th className="px-5 py-4 font-bold">Status</th>
                  <th className="px-5 py-4 font-bold">Created</th>
                  <th className="px-5 py-4 font-bold">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-primary/10">
                {loadingStudents ? (
                  <TableSkeleton columns={10} />
                ) : displayedStudents.length === 0 ? (
                  <tr>
                    <td className="px-5 py-6 text-primary/70" colSpan="10">
                      {studentSearch
                        ? "No student matches your search."
                        : "No students registered yet."}
                    </td>
                  </tr>
                ) : (
                  displayedStudents.map((student, index) => (
                    <tr
                      key={student._id}
                      className="text-primary/80 transition duration-300 hover:bg-primary/5"
                    >
                      <td className="px-5 py-4 font-bold text-primary">
                        {(visibleStudentPage - 1) * PAGE_SIZE + index + 1}
                      </td>
                      <td className="px-5 py-4 font-semibold text-primary">
                        {student.full_name}
                      </td>
                      <td className="px-5 py-4">{student.admission_no}</td>
                      <td className="px-5 py-4">{student.class}</td>
                      <td className="px-5 py-4">
                        {student.current_session || "Not set"}
                      </td>
                      <td className="px-5 py-4">
                        {(() => {
                          const enrollment = getLatestStudentFeeEnrollment(
                            student,
                            student.current_session
                          );

                          return enrollment
                            ? `${formatFeeCategory(enrollment.fee_category)} - ${enrollment.term}${
                                Number(enrollment.discount_amount || 0) > 0
                                  ? ` (${new Intl.NumberFormat("en-NG", {
                                      style: "currency",
                                      currency: "NGN",
                                      maximumFractionDigits: 0,
                                    }).format(enrollment.discount_amount)} discount)`
                                  : ""
                              }`
                            : "Not set";
                        })()}
                      </td>
                      <td className="px-5 py-4">{student.gender || "Not set"}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-4 py-2 text-sm font-bold ${
                            student.status === "graduated"
                              ? "bg-green-500/10 text-green-700"
                              : student.status === "left"
                                ? "bg-red-500/10 text-red-700"
                              : "bg-button/10 text-primary"
                          }`}
                        >
                          {student.status === "graduated"
                            ? "Graduated"
                            : student.status === "left"
                              ? "Left School"
                              : "Active"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {student.createdAt
                          ? new Date(student.createdAt).toLocaleDateString()
                          : "Not available"}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleEdit(student)}
                            className="rounded-xl bg-button px-4 py-2 text-sm font-bold text-secondary"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteRequest(student)}
                            className="rounded-xl bg-red-500/20 px-4 py-2 text-sm font-bold text-red-200"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationControls
            currentPage={visibleStudentPage}
            totalItems={filteredStudentRecords.length}
            pageSize={PAGE_SIZE}
            onPageChange={setStudentPage}
          />
        </section>
      </div>
    </div>
  );
}

export default StudentManagement;

