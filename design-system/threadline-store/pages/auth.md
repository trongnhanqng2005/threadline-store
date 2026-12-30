# Auth — Page Override

**Inherits:** [MASTER.md](../MASTER.md)
**Scope:** Public sign-in and customer registration at `/login` and `/register`.
**Review gate:** Proposed for independent Design Reviewer approval before React/CSS changes. No implementation approval is implied by this document.

## Page composition

- Keep the shared storefront shell and use a two-column editorial composition on desktop: a bundled lookbook photograph beside a narrow, readable form column (about 28rem). Use `frontend/public/images/hero-threadline.webp` as the first image candidate: it is a wide, neutral fashion photograph with both models on its right half and useful negative space on the left. Reserve a stable media ratio and crop with `object-position` so faces and garments remain visible; do not put form copy over the photo. If the actual rendered crop cannot preserve both models at 1440px and 1100px, adjust the crop or use the uncropped image in its natural wide frame. The photograph is demo imagery, not a product claim.
- Give each route one clear Vietnamese heading, one short supporting sentence, and a visible switch link to the other route. Keep the `next` return destination legible and easy to reach. Do not add testimonials, OAuth options, password reset, or decorative card chrome.
- At mobile widths, show only the form composition; hide the editorial image and keep the shared page gutter. At 375px the form fills available width with no horizontal overflow. At 768px and 1024px preserve comfortable reading width and avoid squeezing the fields into a second column.
- Use a flat white surface, existing monochrome tokens, square controls, and quiet hairline separators. Form controls use the stronger input boundary token, not the decorative hairline. Keep Lora for editorial headings and the existing system sans for UI; verify Vietnamese diacritics and combining marks.

## Form behavior

- Login fields: email, password, and an unchecked-by-default “Giữ đăng nhập” checkbox. Registration fields: full name, email, optional phone, and password; do not show “Giữ đăng nhập” on registration unless the product/API contract explicitly adds that behavior.
- Use visible labels and the appropriate native types and autocomplete (`name`, `email`, `tel`, `current-password`, `new-password`). Permit password-manager use and paste. Do not disable autocomplete or block paste.
- Add a password visibility button beside each password input. It toggles password/text without clearing or moving the insertion point, is reachable in normal keyboard order, has a visible focus indicator and a minimum 44×44px target, and exposes a changing Vietnamese accessible name (“Hiện mật khẩu” / “Ẩn mật khẩu”) plus `aria-pressed`. Treat the eye icon as decorative to assistive technology; do not use icon color alone to communicate state.
- “Giữ đăng nhập” is optional and initially unchecked. Unchecked login requests `remember_me: false` and stores the session in `sessionStorage`; checked login requests `remember_me: true` and stores it in `localStorage`. The approved session duration is 1 hour unchecked and 7 days checked, with the API-issued expiry authoritative. Explain the cross-tab/reload effect briefly in adjacent helper text, without implying persistence after expiry or logout. The control itself is a native checkbox with an associated label and at least a 44px practical hit area.
- Keep submit full-width and at least 44px high. Show a concise pending label (“Đang đăng nhập…” / “Đang tạo tài khoản…”), disabled semantics, and prevent duplicate submission. Keep all entered values after a recoverable failure.
- Show each field validation error beside its field and associate it with that input using `aria-describedby`; set `aria-invalid`. For multiple field errors, show a linked summary before the fields, retain every inline error, and focus the summary after submit. Summary links move focus to their matching field. For one invalid field, focus that field. Do not move focus while the user is typing.
- Keep API failure groups distinct and actionable: `422` validation beside the affected fields; `409` duplicate email/phone beside that field; `401` invalid credentials as one neutral “Email hoặc mật khẩu không đúng” message; `403` locked/forbidden access with the API’s account-safe message; `503` temporary service/database unavailability with a retry-later message; unexpected `500` server failure with a clear retry message; network/fetch failure with a connection message. Do not present an HTTP/server failure as invalid input, and do not clear values after recoverable failures. Announce form-level errors using an accessible alert/status semantic.
- On successful login or registration, store the returned session according to `remember_me`. Customers continue to a safe requested `/account` route or `/account`; staff/admin continue to a safe requested `/admin/...` route or `/admin/orders`. Registration role remains customer and is not user-selectable. Do not add password-reset UI in this slice.

## UX acceptance checklist for implementation review

- [ ] At 1440px and 1100px, verify the two editorial columns: shared shell, fashion image and form are balanced; form stays about 28rem wide; image crop preserves faces/garments; no copy overlays the image; Vietnamese heading renders cleanly.
- [ ] At 1024px, 768px and 375px, verify a deliberate single-column form layout, usable gutters, no horizontal overflow, and no image taking space on mobile.
- [ ] Verify email/name/phone/password autocomplete values, native labels, password-manager fill, and paste; labels remain visible when fields are filled or invalid.
- [ ] Keyboard-tab through password visibility, checkbox, submit, and route-switch link. Every control has an unobscured visible focus ring, a minimum 44×44px hit target, and at least 8px separation from neighboring targets. Enter submits; Space toggles the checkbox and password button as expected.
- [ ] Toggle password visibility on login and registration without losing input/caret. Accessible name, `aria-pressed`, input type, and screen-reader announcement match the visible state.
- [ ] Verify “Giữ đăng nhập” starts unchecked; unchecked sends `remember_me: false` and survives only the tab session, checked sends `remember_me: true` and persists across reload/new tabs; both expire at the API-returned deadline and clear on logout.
- [ ] Submit one and several invalid fields. Confirm inline `aria-describedby`/`aria-invalid`, linked summary for multiple errors, correct focus placement, and no focus jump during typing.
- [ ] Exercise invalid credentials (`401`), locked/forbidden (`403`), duplicate email/phone (`409`), validation (`422`), database/service outage (`503`), unexpected server (`500`), and offline/network rejection. Confirm distinct Vietnamese feedback, preserved input, and retry behavior where applicable.
- [ ] Check idle, pending, API failure, and successful navigation states; pending cannot submit twice, text remains visible, and layout does not jump. Check reduced-motion behavior and contrast using inherited MASTER tokens.
- [ ] Verify customer `next=/account/...` is preserved after login; staff/admin default to `/admin/orders` and retain safe `/admin/...` deep links.

## CLI searches and reconciliation

Commands run from the project root (the persist command was allowed to skip existing files; `--force` was not used):

```powershell
python .agents/skills/ui-ux-pro-max/scripts/search.py "clothing storefront account registration responsive form" --design-system --persist --page "auth" --project-name "Threadline Store" --output-dir "D:\laragon\laragon\www\threadline-store"
python .agents/skills/ui-ux-pro-max/scripts/search.py "auth form validation keyboard focus password visibility" --domain ux
python .agents/skills/ui-ux-pro-max/scripts/search.py "React auth form state validation" --stack react
```

The design-system search returned **Minimalism & Swiss Style**, with high contrast, visible focus, and reduced-motion checks. It also returned a generic product-demo pattern, teal/orange palette, and Atkinson Hyperlegible; these conflict with the approved Threadline direction and are not adopted. `MASTER.md` already existed and the CLI reported it was not modified.

The UX search returned password visibility (toggle show/hide), visible focus on every interactive control, and the enhanced “focus not obscured” guidance. The React search returned local `useState` for simple form input/toggle state and context for app-wide auth state. These support native local form state, a keyboard-operable eye button, and clear focus behavior; they do not override the session/auth contract or shared tokens.

All styling, typography, palette, corners, and spacing inherit `design-system/threadline-store/MASTER.md`. No custom token, new font, chromatic accent, shadow, or rounded card is introduced. Independent Design Reviewer approval is still required before implementation.
