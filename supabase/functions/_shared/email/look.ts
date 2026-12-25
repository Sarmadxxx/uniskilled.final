// Which picture and which progress step each email gets. Money, disputes and cancellations stay quiet.
export type Scene = { file: string; h: number; alt: string } | null;
const S = (file: string, h: number, alt: string): Scene => ({ file, h, alt });
const HALL = S('s-hall', 260, 'A library reading hall with long tables'), ARCH = S('s-arch', 240, 'View through an archway to a sunlit campus'), NIGHT = S('s-night', 170, 'The campus lit up at night'), LESSON = S('s-lesson', 240, 'A student in an online lesson'),
  LIB = S('s-library', 200, 'A library at night with reading lamps'), QUIET = S('s-quiet', 115, ''), DAY = S('s-morning', 230, 'The campus courtyard in the morning'), READ = S('s-reading', 240, 'A bright library with tall windows');
export const SCENES: Record<string, Scene> = {
  welcome_student: S('s-campus', 300, 'The Study Campus courtyard in daylight'), welcome_tutor: HALL, tutor_approved: ARCH, university_verified: ARCH, university_added: ARCH,
  signup_code: NIGHT, signin_code: NIGHT, reset_password: NIGHT, password_changed: QUIET, university_code: NIGHT,
  booking_request: HALL, booking_request_sent: HALL, booking_accepted_tutor: HALL, awaiting_payment: HALL, request_nudge_tutor: HALL, course_request_match: READ,
  booking_confirmed: ARCH, payment_received: ARCH, session_rescheduled: ARCH, session_reminder: LESSON, rate_lesson: LESSON,
  payout_sent: LIB, referral_qualified: READ, unread_message: READ, study_morning: DAY, study_weekly: S('s-evening', 240, 'A library in the evening light'),
};
export const sceneFor = (t: string): Scene => t in SCENES ? SCENES[t] : t.startsWith('admin_') || t.endsWith('_admin') ? null : QUIET;
export const STEPS = ['Requested', 'Accepted', 'Paid', 'Lesson'];
export const STEP: Record<string, number> = { booking_request_sent: 1, booking_request: 1, request_nudge_tutor: 1, awaiting_payment: 2, booking_accepted_tutor: 2, payment_reminder: 2, booking_confirmed: 3, payment_received: 3, session_reminder: 3, rate_lesson: 4 };
