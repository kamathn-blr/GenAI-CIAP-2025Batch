import {
  signUpWithEmail,
  signInWithEmail,
  resetPassword,
  signOutUser,
  getCurrentIdToken,
  onAuthChange,
  getFriendlyErrorMessage
} from "./firebase-auth.js";

const state = {
  students: [],
  selectedId: null,
  currentReportStudentId: null,
  toastTimer: null,
  currentUser: null,
  userRole: "teacher",
  roomInfo: null,
  studentReport: null
};
const $ = (selector) => document.querySelector(selector);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function api(path, options = {}) {
  const token = await getCurrentIdToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  options.headers = headers;

  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    throw new Error(data.message || data.error || "Authentication required. Please sign in.");
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function toast(message, error = false) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.toggle("error", error);
  element.classList.add("show");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("show"), 3500);
}

function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
}

function scoreClass(average, marksCount = 1) {
  if (!marksCount) return "";
  return average < 60 ? "low" : average < 75 ? "mid" : "";
}

function updateDateHeader() {
  const dateEl = $("#current-date");
  if (dateEl) {
    const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
    dateEl.textContent = today;
  }
}

function render() {
  const query = $("#search").value.trim().toLowerCase();
  const visible = state.students.filter((s) => `${s.name} ${s.id} ${s.class_name}`.toLowerCase().includes(query));
  $("#nav-count").textContent = state.students.length;
  $("#stat-students").textContent = state.students.length;
  $("#stat-reports").textContent = state.reportCount || 0;

  const scored = state.students.filter((s) => s.marks.length);
  const hasScored = scored.length > 0;
  $("#stat-average").textContent = hasScored ? (scored.reduce((n, s) => n + s.average, 0) / scored.length).toFixed(1) : "—";
  const avgUnit = $("#stat-average-unit");
  if (avgUnit) avgUnit.hidden = !hasScored;

  const hasStudents = state.students.length > 0;
  $("#stat-attendance").textContent = hasStudents ? (state.students.reduce((n, s) => n + Number(s.attendance), 0) / state.students.length).toFixed(1) : "—";
  const attUnit = $("#stat-attendance-unit");
  if (attUnit) attUnit.hidden = !hasStudents;

  $("#student-total").textContent = `Showing ${visible.length} of ${state.students.length} student${state.students.length === 1 ? "" : "s"}`;

  const emptyState = $("#empty-state");
  if (!state.students.length) {
    emptyState.hidden = false;
    emptyState.querySelector("strong").textContent = "Your student list starts here";
    emptyState.querySelector("p").textContent = "Add a student or import marks from a CSV or Excel file.";
    emptyState.querySelector("div:last-child").hidden = false;
  } else if (!visible.length) {
    emptyState.hidden = false;
    emptyState.querySelector("strong").textContent = "No matching students";
    emptyState.querySelector("p").textContent = "Try searching by another student name, ID, or class.";
    emptyState.querySelector("div:last-child").hidden = true;
  } else {
    emptyState.hidden = true;
  }

  $("#student-rows").innerHTML = visible.map((s) => {
    const date = s.updated_at ? new Date(s.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—";
    const avg = s.marks.length ? `${Number(s.average).toFixed(1)}%` : "—";
    const reportText = s.has_report ? "✧ View report" : "✧ Report";
    return `<tr>
      <td><div class="student-cell"><span class="student-avatar">${esc(initials(s.name))}</span><span><span class="student-name">${esc(s.name)}</span><span class="student-id">${esc(s.id)}</span></span></div></td>
      <td>${esc(s.class_name || "—")}</td>
      <td><div class="attendance-wrap"><span>${Number(s.attendance).toFixed(0)}%</span><span class="mini-track"><i style="width:${Math.max(0, Math.min(100, Number(s.attendance)))}%"></i></span></div></td>
      <td><span class="average-pill ${scoreClass(s.average, s.marks.length)}">${avg}</span></td>
      <td>${date}</td>
      <td><div class="row-actions"><button class="row-button" data-action="edit" data-id="${esc(s.id)}">Edit</button><button class="row-button ai" data-action="report" data-id="${esc(s.id)}">${reportText}</button></div></td>
    </tr>`;
  }).join("");
  if (!visible.length) $("#student-rows").innerHTML = "";
}

async function refresh() {
  try {
    const data = await api("/api/students");
    state.students = data.students || [];
    state.reportCount = data.report_count || 0;
    render();
  } catch (error) { toast(error.message, true); }
}

function addMarkRow(mark = {}) {
  const row = document.createElement("div");
  row.className = "mark-row";
  row.innerHTML = `<input aria-label="Subject" data-field="subject" placeholder="e.g. Mathematics" value="${esc(mark.subject || "")}"><input aria-label="Score" data-field="score" type="number" min="0" step="0.1" value="${esc(mark.score ?? "")}" placeholder="0"><input aria-label="Maximum marks" data-field="max_score" type="number" min="0.1" step="0.1" value="${esc(mark.max_score ?? 100)}"><button type="button" class="mark-remove" aria-label="Remove subject">×</button>`;
  row.querySelector(".mark-remove").addEventListener("click", () => row.remove());
  $("#mark-fields").append(row);
}

function openStudent(student = null) {
  state.selectedId = student?.id || null;
  const form = $("#student-form");
  form.reset();
  $("#form-error").textContent = "";
  $("#mark-fields").innerHTML = "";
  $("#dialog-title").textContent = student ? "Edit student" : "Add student";
  $("#delete-student").hidden = !student;
  form.elements.id.readOnly = Boolean(student);
  form.elements.id.value = student?.id || "";
  form.elements.name.value = student?.name || "";
  form.elements.class_name.value = student?.class_name || "";
  form.elements.attendance.value = student?.attendance ?? 90;
  form.elements.notes.value = student?.notes || "";
  (student?.marks?.length ? student.marks : [{}]).forEach(addMarkRow);
  $("#student-dialog").showModal();
}

function collectStudent() {
  const form = $("#student-form");
  const marks = [...$("#mark-fields").querySelectorAll(".mark-row")].map((row) => {
    const scoreVal = row.querySelector('[data-field="score"]').value.trim();
    const maxVal = row.querySelector('[data-field="max_score"]').value.trim();
    return {
      subject: row.querySelector('[data-field="subject"]').value.trim(),
      score: scoreVal === "" ? 0 : Number(scoreVal),
      max_score: maxVal === "" ? 100 : Number(maxVal),
    };
  }).filter((mark) => mark.subject);

  const attVal = form.elements.attendance.value.trim();
  const attendance = attVal === "" ? 90 : Number(attVal);

  return {
    id: form.elements.id.value.trim(),
    name: form.elements.name.value.trim(),
    class_name: form.elements.class_name.value.trim(),
    attendance,
    notes: form.elements.notes.value.trim(),
    marks,
  };
}

function reportMarkup(report) {
  const marks = report.marks.map((m) => {
    const pct = m.max_score > 0 ? (100 * m.score / m.max_score).toFixed(0) : "0";
    return `<div class="report-subject-row"><span>${esc(m.subject)}</span><span>${Number(m.score).toLocaleString()} / ${Number(m.max_score).toLocaleString()}</span><strong>${pct}%</strong></div>`;
  }).join("");
  return `<div class="report-card"><div class="report-student-header"><div><strong>${esc(report.student_name)}</strong><small>${esc(report.student_id)}${report.class_name ? ` · ${esc(report.class_name)}` : ""}</small></div><span class="grade-badge">${esc(report.grade)}</span></div><div class="report-metrics"><div class="report-metric"><small>Overall average</small><strong>${Number(report.average).toFixed(1)}%</strong></div><div class="report-metric"><small>Attendance</small><strong>${Number(report.attendance).toFixed(1)}%</strong></div><div class="report-metric"><small>Subjects</small><strong>${report.marks.length}</strong></div></div><div class="report-subjects"><h3>SUBJECT PERFORMANCE</h3>${marks}</div><div class="remark-box"><h3>AI-GENERATED EDUCATOR REMARK</h3><p>${esc(report.remark)}</p></div></div>`;
}

function displayReport(report, studentId) {
  state.currentReportStudentId = studentId;
  $("#report-name").textContent = `${report.student_name} · Report card`;
  $("#report-meta").textContent = `${report.class_name || "Student"} · Generated ${new Date(report.created_at).toLocaleString()}`;
  $("#report-content").innerHTML = reportMarkup(report);
  $("#report-dialog").showModal();
}

async function showReport(studentId, forceGenerate = false) {
  const student = state.students.find((s) => s.id === studentId);
  if (!student?.marks?.length) {
    toast("Add at least one subject mark before generating a report.", true);
    openStudent(student);
    return;
  }
  const button = document.querySelector(`[data-action="report"][data-id="${CSS.escape(studentId)}"]`);
  if (button) {
    button.disabled = true;
    button.textContent = forceGenerate ? "Regenerating…" : "Loading…";
  }
  const regenBtn = $("#regenerate-report");
  if (forceGenerate && regenBtn) {
    regenBtn.disabled = true;
    regenBtn.textContent = "Regenerating…";
  }

  if (student.has_report && !forceGenerate) {
    try {
      const result = await api(`/api/students/${encodeURIComponent(studentId)}/report`);
      displayReport(result.report, studentId);
      return;
    } catch (_err) {
      // Fallback to generating if report not found
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "✧ View report";
      }
    }
  }

  toast("Generating report remark with Gemini…");
  try {
    const result = await api(`/api/students/${encodeURIComponent(studentId)}/report`, { method: "POST" });
    displayReport(result.report, studentId);
    await refresh();
  } catch (error) {
    toast(error.message, true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "✧ View report";
    }
    if (regenBtn) {
      regenBtn.disabled = false;
      regenBtn.textContent = "Regenerate ✧";
    }
  }
}

function selectFile() { $("#file-input").click(); }

$("#new-student").addEventListener("click", () => openStudent());
$("#panel-add").addEventListener("click", () => openStudent());
$("#empty-add").addEventListener("click", () => openStudent());
$("#add-mark").addEventListener("click", () => addMarkRow());
$("#cancel-dialog").addEventListener("click", () => $("#student-dialog").close());
$("#import-button").addEventListener("click", selectFile);
$("#banner-import").addEventListener("click", selectFile);
$("#empty-import").addEventListener("click", selectFile);
$("#search").addEventListener("input", render);

$("#student-rows").addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const student = state.students.find((s) => s.id === button.dataset.id);
  if (button.dataset.action === "edit") openStudent(student);
  if (button.dataset.action === "report") showReport(button.dataset.id);
});

$("#student-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#form-error").textContent = "";
  const data = collectStudent();
  try {
    await api("/api/students", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    $("#student-dialog").close();
    toast(state.selectedId ? "Student record updated." : "Student added.");
    await refresh();
  } catch (error) { $("#form-error").textContent = error.message; }
});

$("#delete-student").addEventListener("click", async () => {
  if (!state.selectedId || !confirm("Delete this student, marks, and generated reports?")) return;
  try {
    await api(`/api/students/${encodeURIComponent(state.selectedId)}`, { method: "DELETE" });
    $("#student-dialog").close();
    toast("Student record deleted.");
    await refresh();
  } catch (error) { $("#form-error").textContent = error.message; }
});

$("#file-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const data = new FormData();
  data.append("file", file);
  try {
    const result = await api("/api/import", { method: "POST", body: data });
    toast(`Imported ${result.imported} student${result.imported === 1 ? "" : "s"}.`);
    await refresh();
  } catch (error) { toast(error.message, true); }
  finally { event.target.value = ""; }
});

$("#regenerate-report").addEventListener("click", () => {
  if (state.currentReportStudentId) {
    showReport(state.currentReportStudentId, true);
  }
});

function handleBackdropClick(dialog, event) {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  const isInDialog = (
    rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
    rect.left <= event.clientX && event.clientX <= rect.left + rect.width
  );
  if (!isInDialog) dialog.close();
}

$("#close-report").addEventListener("click", () => $("#report-dialog").close());
$("#close-report-bottom").addEventListener("click", () => $("#report-dialog").close());
$("#print-report").addEventListener("click", () => window.print());
$("#report-dialog").addEventListener("click", (event) => handleBackdropClick($("#report-dialog"), event));

$("#student-dialog").addEventListener("click", (event) => handleBackdropClick($("#student-dialog"), event));
$("#student-dialog").addEventListener("close", () => {
  state.selectedId = null;
  $("#form-error").textContent = "";
});

document.querySelectorAll(".side-nav .nav-item").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".side-nav .nav-item").forEach((el) => el.classList.remove("active"));
    link.classList.add("active");
  });
});

// --- Firebase Authentication UI Management ---
let currentAuthMode = "login"; // "login" | "signup"

function setAuthAlert(message, type = "error") {
  const alertEl = $("#auth-alert");
  if (!alertEl) return;
  if (!message) {
    alertEl.hidden = true;
    alertEl.textContent = "";
    return;
  }
  alertEl.textContent = message;
  alertEl.className = `auth-alert ${type}`;
  alertEl.hidden = false;
}

let currentRole = "teacher";

function setRole(role) {
  currentRole = role;
  const roleInput = $("#auth-role");
  if (roleInput) roleInput.value = role;

  const btnTeacher = $("#role-btn-teacher");
  const btnStudent = $("#role-btn-student");
  btnTeacher?.classList.toggle("active", role === "teacher");
  btnStudent?.classList.toggle("active", role === "student");

  const fieldRoomCode = $("#field-room-code");
  if (fieldRoomCode) {
    const showCode = currentAuthMode === "signup" && role === "student";
    fieldRoomCode.hidden = !showCode;
    fieldRoomCode.style.setProperty("display", showCode ? "flex" : "none", "important");
  }

  if (currentAuthMode === "signup") {
    const submitText = $("#auth-submit-text");
    const authSubtitle = $("#auth-subtitle");
    if (submitText) submitText.textContent = role === "teacher" ? "Create teacher account" : "Create student account";
    if (authSubtitle) {
      authSubtitle.textContent = role === "teacher"
        ? "Create your workspace to generate a unique room code and manage student marks."
        : "Join your teacher's room with their unique code to view your marks and remarks.";
    }
  }
}

function setAuthMode(mode) {
  currentAuthMode = mode;
  setAuthAlert(null);
  const isSignup = mode === "signup";
  $("#tab-login")?.classList.toggle("active", !isSignup);
  $("#tab-login")?.setAttribute("aria-selected", String(!isSignup));
  $("#tab-signup")?.classList.toggle("active", isSignup);
  $("#tab-signup")?.setAttribute("aria-selected", String(isSignup));

  const fieldRole = $("#field-role");
  const fieldName = $("#field-name");
  const fieldConfirm = $("#field-confirm");
  const fieldRoomCode = $("#field-room-code");
  const forgotBtn = $("#forgot-password-btn");

  if (fieldRole) {
    fieldRole.hidden = !isSignup;
    fieldRole.style.setProperty("display", isSignup ? "flex" : "none", "important");
  }
  if (fieldName) {
    fieldName.hidden = !isSignup;
    fieldName.style.setProperty("display", isSignup ? "flex" : "none", "important");
  }
  if (fieldConfirm) {
    fieldConfirm.hidden = !isSignup;
    fieldConfirm.style.setProperty("display", isSignup ? "flex" : "none", "important");
  }
  if (fieldRoomCode) {
    const showCode = isSignup && currentRole === "student";
    fieldRoomCode.hidden = !showCode;
    fieldRoomCode.style.setProperty("display", showCode ? "flex" : "none", "important");
  }
  if (forgotBtn) {
    forgotBtn.hidden = isSignup;
    forgotBtn.style.setProperty("display", isSignup ? "none" : "inline-block", "important");
  }

  const authTitle = $("#auth-title");
  const authSubtitle = $("#auth-subtitle");
  const submitText = $("#auth-submit-text");

  if (authTitle) authTitle.textContent = isSignup ? "Create Account" : "Classroom Portal";
  if (authSubtitle) {
    if (isSignup) {
      authSubtitle.textContent = currentRole === "teacher"
        ? "Create your workspace to generate a unique room code and manage student marks."
        : "Join your teacher's room with their unique code to view your marks and remarks.";
    } else {
      authSubtitle.textContent = "Sign in to manage student marks, calculate averages, and view AI report cards.";
    }
  }
  if (submitText) {
    submitText.textContent = isSignup
      ? (currentRole === "teacher" ? "Create teacher account" : "Create student account")
      : "Sign in to workspace";
  }
}

function wirePasswordToggle(buttonSelector, inputSelector) {
  const btn = $(buttonSelector);
  const input = $(inputSelector);
  if (!btn || !input) return;

  btn.addEventListener("click", () => {
    const isPassword = input.type === "password";
    input.type = isPassword ? "text" : "password";

    const eyeShow = btn.querySelector(".eye-show");
    const eyeHide = btn.querySelector(".eye-hide");
    if (eyeShow && eyeHide) {
      eyeShow.style.setProperty("display", isPassword ? "none" : "block", "important");
      eyeHide.style.setProperty("display", isPassword ? "block" : "none", "important");
    }
    btn.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
    btn.setAttribute("title", isPassword ? "Hide password" : "Show password");
  });
}

async function loadStudentDashboard() {
  try {
    const data = await api("/api/student/dashboard");
    const joinScreen = $("#student-join-screen");
    const enrolledScreen = $("#student-enrolled-screen");

    if (!data.enrolled) {
      if (joinScreen) {
        joinScreen.hidden = false;
        joinScreen.style.setProperty("display", "block", "important");
      }
      if (enrolledScreen) {
        enrolledScreen.hidden = true;
        enrolledScreen.style.setProperty("display", "none", "important");
      }
      return;
    }

    if (joinScreen) {
      joinScreen.hidden = true;
      joinScreen.style.setProperty("display", "none", "important");
    }
    if (enrolledScreen) {
      enrolledScreen.hidden = false;
      enrolledScreen.style.setProperty("display", "block", "important");
    }

    const roomNameEl = $("#st-room-name");
    const teacherNameEl = $("#st-teacher-name");
    const roomCodeEl = $("#st-room-code-display");

    if (roomNameEl) roomNameEl.textContent = data.room?.room_name || "Classroom";
    if (teacherNameEl) teacherNameEl.textContent = data.room?.teacher_name || "Educator";
    if (roomCodeEl) roomCodeEl.textContent = data.room?.code || "—";

    const hasMarks = Array.isArray(data.marks) && data.marks.length > 0;
    const statAvg = $("#st-stat-average");
    const avgUnit = $("#st-stat-average-unit");
    if (statAvg) statAvg.textContent = hasMarks ? Number(data.average).toFixed(1) : "—";
    if (avgUnit) avgUnit.hidden = !hasMarks;

    const statAtt = $("#st-stat-attendance");
    const attUnit = $("#st-stat-attendance-unit");
    const hasAtt = Number(data.attendance) > 0;
    if (statAtt) statAtt.textContent = hasAtt ? Number(data.attendance).toFixed(0) : "—";
    if (attUnit) attUnit.hidden = !hasAtt;

    const statSubj = $("#st-stat-subjects");
    if (statSubj) statSubj.textContent = hasMarks ? data.marks.length : 0;

    const statRepStatus = $("#st-stat-report-status");
    const statRepSub = $("#st-stat-report-sub");
    if (statRepStatus) statRepStatus.textContent = data.report ? "Available" : "Pending";
    if (statRepSub) {
      statRepSub.textContent = data.report
        ? (data.report.grade ? `Grade ${data.report.grade} assigned` : "AI report ready")
        : "Awaiting educator remark";
    }

    // Feedback banner
    const feedbackBanner = $("#st-feedback-banner");
    const feedbackText = $("#st-feedback-text");
    if (data.report && data.report.remark) {
      if (feedbackBanner) {
        feedbackBanner.hidden = false;
        feedbackBanner.style.setProperty("display", "flex", "important");
      }
      if (feedbackText) feedbackText.textContent = data.report.remark;
      state.studentReport = data.report;
    } else {
      if (feedbackBanner) {
        feedbackBanner.hidden = true;
        feedbackBanner.style.setProperty("display", "none", "important");
      }
      state.studentReport = null;
    }

    // Marks table
    const tbody = $("#st-marks-rows");
    const emptyMarks = $("#st-empty-marks");
    if (tbody) {
      if (hasMarks) {
        if (emptyMarks) {
          emptyMarks.hidden = true;
          emptyMarks.style.setProperty("display", "none", "important");
        }
        tbody.innerHTML = data.marks.map((m) => {
          const pct = m.max_score > 0 ? (100 * m.score / m.max_score) : 0;
          const badgeClass = pct >= 75 ? "aqua" : pct >= 50 ? "amber" : "lilac";
          const badgeLabel = pct >= 85 ? "Excellent" : pct >= 70 ? "Good" : pct >= 50 ? "Satisfactory" : "Needs Support";
          return `<tr>
            <td><strong>${esc(m.subject)}</strong></td>
            <td>${Number(m.score).toLocaleString()}</td>
            <td>${Number(m.max_score).toLocaleString()}</td>
            <td><span class="average-pill ${scoreClass(pct, 1)}">${pct.toFixed(0)}%</span></td>
            <td><span class="stat-foot">${badgeLabel}</span></td>
          </tr>`;
        }).join("");
      } else {
        tbody.innerHTML = "";
        if (emptyMarks) {
          emptyMarks.hidden = false;
          emptyMarks.style.setProperty("display", "block", "important");
        }
      }
    }
  } catch (error) {
    toast(error.message, true);
  }
}

async function setAuthState(user) {
  state.currentUser = user;
  const overlay = $("#auth-overlay");
  const shell = $("#app-shell");

  if (user) {
    if (overlay) {
      overlay.hidden = true;
      overlay.style.setProperty("display", "none", "important");
    }
    if (shell) {
      shell.hidden = false;
      shell.style.setProperty("display", "block", "important");
    }

    const displayName = user.displayName || user.email?.split("@")[0] || "User";
    const email = user.email || "";
    const photoURL = user.photoURL;

    const nameEl = $("#user-display-name");
    const emailEl = $("#user-email");
    if (nameEl) nameEl.textContent = displayName;
    if (emailEl) emailEl.textContent = email;
    const headingUser = $("#heading-user-name");
    if (headingUser) headingUser.textContent = displayName;

    const userInitial = (displayName[0] || "U").toUpperCase();
    const profileAvatar = $("#profile-avatar");
    const profileImg = $("#profile-img");
    const topAvatar = $("#top-avatar");
    const topAvatarImg = $("#top-avatar-img");

    if (photoURL) {
      if (profileImg) { profileImg.src = photoURL; profileImg.hidden = false; }
      if (profileAvatar) profileAvatar.hidden = true;
      if (topAvatarImg) { topAvatarImg.src = photoURL; topAvatarImg.hidden = false; }
      if (topAvatar) topAvatar.hidden = true;
    } else {
      if (profileImg) profileImg.hidden = true;
      if (profileAvatar) { profileAvatar.textContent = userInitial; profileAvatar.hidden = false; }
      if (topAvatarImg) topAvatarImg.hidden = true;
      if (topAvatar) { topAvatar.textContent = userInitial; topAvatar.hidden = false; }
    }

    try {
      const me = await api("/api/auth/me");
      state.userRole = me.user?.role || "teacher";
      state.roomInfo = me.room || null;
    } catch (_err) {
      state.userRole = "teacher";
      state.roomInfo = null;
    }

    const isTeacher = state.userRole !== "student";
    const teacherView = $("#teacher-view");
    const studentView = $("#student-view");
    const roomBadge = $("#top-room-badge");
    const roomCodeEl = $("#top-room-code");
    const roleSubtitle = $("#sidebar-role-subtitle");
    const newStudentBtn = $("#new-student");

    if (roleSubtitle) {
      roleSubtitle.textContent = isTeacher ? "Teacher workspace" : "Student portal";
    }

    document.querySelectorAll(".teacher-nav-item").forEach((el) => {
      el.style.display = isTeacher ? "" : "none";
    });

    if (newStudentBtn) {
      newStudentBtn.style.display = isTeacher ? "" : "none";
    }

    if (isTeacher) {
      if (teacherView) {
        teacherView.hidden = false;
        teacherView.style.setProperty("display", "block", "important");
      }
      if (studentView) {
        studentView.hidden = true;
        studentView.style.setProperty("display", "none", "important");
      }
      if (roomBadge) {
        roomBadge.hidden = false;
        roomBadge.style.setProperty("display", "inline-flex", "important");
      }
      if (roomCodeEl && state.roomInfo?.code) {
        roomCodeEl.textContent = state.roomInfo.code;
      }
      refresh();
    } else {
      if (teacherView) {
        teacherView.hidden = true;
        teacherView.style.setProperty("display", "none", "important");
      }
      if (studentView) {
        studentView.hidden = false;
        studentView.style.setProperty("display", "block", "important");
      }
      if (roomBadge) {
        roomBadge.hidden = true;
        roomBadge.style.setProperty("display", "none", "important");
      }
      loadStudentDashboard();
    }
  } else {
    if (shell) {
      shell.hidden = true;
      shell.style.setProperty("display", "none", "important");
    }
    if (overlay) {
      overlay.hidden = false;
      overlay.style.setProperty("display", "flex", "important");
    }
    state.students = [];
    state.reportCount = 0;
    state.userRole = "teacher";
    state.roomInfo = null;
    state.studentReport = null;
  }
}

// Auth Event Listeners
$("#tab-login")?.addEventListener("click", () => setAuthMode("login"));
$("#tab-signup")?.addEventListener("click", () => setAuthMode("signup"));

$("#role-btn-teacher")?.addEventListener("click", () => setRole("teacher"));
$("#role-btn-student")?.addEventListener("click", () => setRole("student"));

wirePasswordToggle("#toggle-password", "#auth-password");
wirePasswordToggle("#toggle-confirm-password", "#auth-confirm");

$("#copy-room-code-btn")?.addEventListener("click", () => {
  const code = $("#top-room-code")?.textContent?.trim();
  if (code && code !== "—") {
    navigator.clipboard?.writeText(code).then(() => {
      toast(`Room code ${code} copied to clipboard!`);
    }).catch(() => {
      toast(`Room code is: ${code}`);
    });
  }
});

$("#st-join-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("#st-join-code-input")?.value.trim().toUpperCase();
  if (!code) {
    toast("Please enter a room code.", true);
    return;
  }
  const btn = $("#st-join-btn");
  if (btn) btn.disabled = true;
  try {
    const res = await api("/api/rooms/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_code: code })
    });
    toast(`Joined ${res.room?.teacher_name || "classroom"} successfully!`);
    await loadStudentDashboard();
  } catch (err) {
    toast(err.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
});

$("#st-switch-room-btn")?.addEventListener("click", () => {
  const joinScreen = $("#student-join-screen");
  const enrolledScreen = $("#student-enrolled-screen");
  if (joinScreen && enrolledScreen) {
    enrolledScreen.hidden = true;
    enrolledScreen.style.setProperty("display", "none", "important");
    joinScreen.hidden = false;
    joinScreen.style.setProperty("display", "block", "important");
    $("#st-join-code-input")?.focus();
  }
});

$("#st-view-full-report-btn")?.addEventListener("click", () => {
  if (state.studentReport) {
    displayReport(state.studentReport, state.studentReport.student_id);
    const regenBtn = $("#regenerate-report");
    if (regenBtn) regenBtn.hidden = true;
  }
});

$("#forgot-password-btn")?.addEventListener("click", async () => {
  const email = $("#auth-email")?.value.trim();
  if (!email) {
    setAuthAlert("Please enter your email address to receive password reset instructions.", "error");
    $("#auth-email")?.focus();
    return;
  }
  try {
    await resetPassword(email);
    setAuthAlert(`Password reset link sent to ${email}. Please check your inbox.`, "success");
  } catch (err) {
    setAuthAlert(getFriendlyErrorMessage(err), "error");
  }
});

async function handleSignOut() {
  try {
    await signOutUser();
    setAuthState(null);
    toast("Signed out successfully.");
  } catch (err) {
    toast(getFriendlyErrorMessage(err), true);
  }
}
$("#sign-out-btn")?.addEventListener("click", handleSignOut);
$("#top-sign-out")?.addEventListener("click", handleSignOut);

$("#auth-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setAuthAlert(null);

  const email = $("#auth-email")?.value.trim();
  const password = $("#auth-password")?.value || "";
  const name = $("#auth-name")?.value.trim() || "";
  const confirm = $("#auth-confirm")?.value || "";
  const role = $("#auth-role")?.value || currentRole;
  const roomCode = $("#auth-room-code")?.value.trim().toUpperCase() || "";

  if (!email) {
    setAuthAlert("Please enter your email address.");
    $("#auth-email")?.focus();
    return;
  }
  if (!password || password.length < 6) {
    setAuthAlert("Password must be at least 6 characters long.");
    $("#auth-password")?.focus();
    return;
  }

  if (currentAuthMode === "signup") {
    if (!name) {
      setAuthAlert("Please enter your full name.");
      $("#auth-name")?.focus();
      return;
    }
    if (password !== confirm) {
      setAuthAlert("Passwords do not match. Please re-enter.");
      $("#auth-confirm")?.focus();
      return;
    }
  }

  const submitBtn = $("#auth-submit");
  const spinner = $("#auth-spinner");
  const btnText = $("#auth-submit-text");

  if (submitBtn) submitBtn.disabled = true;
  if (spinner) spinner.hidden = false;

  try {
    let user;
    if (currentAuthMode === "signup") {
      user = await signUpWithEmail(name, email, password);
      // Sync profile & room to backend
      try {
        await api("/api/auth/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, role, room_code: roomCode })
        });
      } catch (profErr) {
        console.warn("Could not sync profile to backend:", profErr);
      }
      toast(role === "teacher" ? "Teacher account created with room!" : "Student account created!");
    } else {
      user = await signInWithEmail(email, password);
      toast("Welcome back! Signed in.");
    }
    if (user) {
      await setAuthState(user);
    }
  } catch (err) {
    setAuthAlert(getFriendlyErrorMessage(err), "error");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
    if (spinner) spinner.hidden = true;
  }
});

updateDateHeader();
setRole("teacher");
setAuthMode("login");

// Observe Firebase Auth State
onAuthChange(async (user) => {
  await setAuthState(user);
});
