# Account and Addresses — Page Override

**Inherits:** [MASTER.md](../MASTER.md)
**Scope:** Protected profile and address book at `/account` and `/account/addresses`.

## Page composition

- Keep the shared storefront shell. Start the account area with a clear “Tài khoản” heading and a compact text navigation for “Hồ sơ” and “Sổ địa chỉ”. Mark the current destination with text and semantic state; do not rely on color alone.
- At desktop widths, use a modest navigation column beside a readable main column. At mobile widths, stack the navigation before the page content and keep buttons and links reachable. Avoid dashboard cards, large empty gutters, decorative icons, and unnecessary panels.
- Use the shared white/stone/ink surfaces, 0–2px corners, visible control borders, flat surfaces, and 1px separators. Address rows can use hairlines for separation, not as their only interactive boundary.
- Keep profile content and address content visually distinct through headings and spacing. Use concise, sentence-case Vietnamese copy.

## Profile

- Show the authenticated role as “Khách hàng”, “Nhân viên”, or “Quản trị viên”. Staff/admin can view and update their own profile; customer address and order navigation remains customer-only.
- Present the current full name, email, and optional phone in a simple form with visible labels. The email is editable under the API contract; do not imply that it is verified.
- Provide one clear save button. Keep edits in the form while a request is pending or after a recoverable error. Show each field error beside and associated with its input; duplicate-email/phone errors belong near the matching input. When submission produces multiple validation errors, show a linked summary before the fields and keep every inline error visible, set `aria-invalid`, and move focus to the summary. Summary links move focus to the matching field. For one invalid field, focus that field directly.
- Distinguish loading, saved, validation, API failure, and locked-account states with text and accessible status semantics.

## Address book

- Show a flat list of the customer’s addresses with recipient name/phone, street, ward, province, and district only when district is present. Never render `null`, an empty district label, or invented location data.
- Include clear buttons for adding, editing, deleting, and “Đặt làm mặc định”. Mark the current default with a visible text label. If an address is default, allow “Bỏ chọn mặc định”; the list may validly have no default address.
- Add and edit forms use visible labels for recipient name, phone, province, district, ward, and street address. Associate inline errors with their inputs using `aria-describedby` and mark invalid inputs with `aria-invalid`. If submission returns several field errors, show a linked summary before the fields, keep all inline errors visible, and focus the summary; each summary link moves focus to its matching input. For one invalid field, focus it directly. District is optional and may be left blank; submit `district: null` when blank. Explain the optional field briefly without implying that every province uses a district.
- Make the default choice explicit in the form. A user can select an address as default or save it without changing the current selection. Updating the default should produce clear pending and success feedback.
- Ask for confirmation before deleting an address. After deletion, show the updated list; if the removed address was default, do not imply that another address was automatically selected.
- Provide a concise empty state with a “Thêm địa chỉ” button, plus loading, form validation, API failure, mutation-pending, and pagination states. Keep entered values on recoverable failures.

## Protected and interaction states

- Do not expose profile or address data before the current user has been loaded. Show a restrained loading state while `/me` is checked.
- Keep profile access aligned with the authenticated principal. The address book is customer-only; staff/admin may use the profile endpoint but must not see customer address routes.
- For an unauthenticated or expired session, preserve a clear route to login. When the API returns 401, clear the session and auth state; for a locked account, show a clear access message.
- Put a visibly labeled “Đăng xuất” button in the account navigation or shared header. It must be reachable by keyboard, keep a visible focus indicator, and have a minimum 44×44px target. While logout is pending, disable duplicate activation and change the label to “Đang đăng xuất…”. On success, clear local session/auth state, announce “Đã đăng xuất”, and redirect to `/login`. On 401 or network failure, also clear local state and redirect; communicate when the API could not confirm logout.
- Use semantic links, buttons, inputs, and checkbox/switch semantics. Associate field errors with their controls; announce asynchronous results accessibly. Keep keyboard focus visible and stable after save, delete, or default selection.
- Interactive targets are at least 44×44px with at least 8px separation. Avoid hover-only actions. Respect reduced motion and prevent layout shifts during state changes.
- Verify the Vietnamese font rendering and no horizontal overflow at 375px, 768px, 1024px, 1100px, and 1440px.

## CLI reconciliation

The `ui-ux-pro-max` aggregate search returned a trust/corporate pattern, navy/green colors, and Poppins/Open Sans. Those recommendations conflict with the approved Threadline MASTER and are not adopted. The useful minimalist layout and accessible state guidance is represented above; all other decisions inherit MASTER.

## UX evidence for profile role access

- CLI UX query `accessible role status profile authorization` returned native button/state semantics, submission feedback, and accessible names. The profile role is therefore visible text, and save/error state remains text announced through status/alert semantics.
- CLI React query `React auth redirect role state` supports keeping role in the existing app-wide auth context while displaying it in the profile.
- Acceptance: role text matches the authenticated role; staff/admin can save their own profile; address/order links are absent for staff/admin; focus and field errors retain the form behavior above.

## Storefront access to administration

- In the shared storefront header and account sidebar, show “Trang quản trị” only after auth context resolves to role `admin` or `staff`; link directly to `/admin/orders`. Guests, locked users and customers do not see it. The backend remains the authorization boundary.
- In the account sidebar, keep the link with the existing account navigation and visible keyboard focus; at narrow widths it wraps without horizontal overflow. In the storefront header, place the labeled link in the account/navigation area at desktop and in the mobile category disclosure. Do not add a second role lookup or API call.
- Acceptance: inspect resolved guest/customer/staff/admin states and loading state; verify visibility and destination, keyboard focus, mobile layout at 375px and desktop at 1440/1100px. Existing account routes and customer-only links retain their behavior.
