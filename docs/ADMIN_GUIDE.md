# Administrator and staff guide

Web app: `https://<your domain>/` · Mobile app: `https://<your domain>/m` (install from Chrome's menu).

## Roles

| Role | Can |
|---|---|
| Super Admin | Everything: users, screens, gateways, ERP settings, audit. Approves announcements **only if another Super Admin authorised it** (Users → edit → "May approve announcements") |
| Principal | Approve/reject announcements; create, authorise and publish emergency alerts; reports, audit, ERP data (read) |
| HOD | Staff rights + read-only review of their department's announcements and LED delivery status (cannot approve) |
| Faculty / Staff | Create, edit and submit their own announcements (with the AI assistant) |
| LED Operator | Publish approved announcements to screens, schedules, emergency publishing, LED operations, hardware discovery |
| Student / Viewer | Read published announcements (students: those meant for students), mobile app, notifications |

## Student sign-up
When `SIGNUP_ENABLED=true`, anyone with an address at `SIGNUP_ALLOWED_DOMAINS` can create a **Student** account at `/m/signup` (the role is fixed by the server; staff and other roles are still created only by a Super Admin). The email address is **not verified by a link**: someone who knows a student's college address could register it first. Remove such accounts in Users, and consider adding email verification before opening sign-up widely.

## First steps (Super Admin)
1. Sign in with the seeded admin account and change the password (you are asked to).
2. **Users → Add user** for each person, with role and **department** (needed for department targeting and HOD review). New users must change their password at first sign-in.
3. **Screens:** check or rename the screens. Demo screens are *simulated* (browser display pages at `/display/<slug>`). Open those pages on the TVs/monitors you use as displays.
4. Optional:
   * **ERP Integration:** add a connection. Use *mock* to try it; a REST connection only once the college confirms its ERP API.
   * **Monitoring → Register gateway** for the LED gateway agent (see [LED_GATEWAY_SETUP.md](LED_GATEWAY_SETUP.md)).
5. **System health:** `GET /api/system/status` with an admin session, or watch [OPERATIONS.md](OPERATIONS.md) monitoring.

## Everyday workflow
1. **Staff/HOD:** Announcements → New (or **AI Assistant** to draft and translate to Telugu: review the text, then confirm "I reviewed it"). Choose category, audience (all / students / staff), departments, screens and the display window. Save the draft, then **Submit**.
2. **Principal:** Approvals → Pending. Open, then **Approve** (optional comment) or **Reject** (a reason is required; the author sees it). History: Approvals → History.
3. **LED Operator:** Publish to Screens (or LED Operations → Send to screen). Follow the delivery status. "Simulated" means a browser display page, not a physical board. Retry failed deliveries from LED Operations → Failed.
4. **Notifications:** when an announcement is published, the matching users get it in Alerts and as a push notification (if enabled on their phone).

## Emergency alerts
Emergency → New → severity, message, screens, duration → the Principal authorises (a Principal may self-authorise critical alerts, depending on `EMERGENCY_SELF_APPROVAL`) → **Publish**. Every user gets an urgent push, and screens switch to the alert until it expires or is cancelled. **The platform does not replace the college's PA system or evacuation procedure.**

## Scheduling
Schedules → New: one-off or recurring windows for an approved announcement. A schedule that overlaps another on the same screen follows that screen's conflict policy (exclusive or by priority).

## Mobile app for staff
The mobile app has the same rules:
* **My posts:** status, rejection reasons, submit.
* **Approvals:** for the Principal.
* **LED:** for operators.

Editing a long announcement opens the full form, which works on phones.

## Security practices
* Never share accounts. Disable users who leave (Users → edit → inactive). "Sign out everywhere" on the profile page ends all sessions and stops pushes to old phones.
* Rejection reasons and draft contents are never put in push notifications. Push texts of published announcements are public anyway.
* The audit log (Super Admin, Principal) records sign-ins, approvals, publishing, settings and key changes.
