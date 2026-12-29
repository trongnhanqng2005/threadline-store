# Auth — Page Override

**Inherits:** [MASTER.md](../MASTER.md)
**Scope:** Public sign-in and customer registration at `/login` and `/register`.

## Page composition

- Keep the shared storefront shell and a single, narrow form column (about 28rem) centered in the main content. Do not add a promotional hero, illustration, testimonials, OAuth options, or extra chrome around the form.
- Give each route one clear heading, a short Vietnamese sentence, and a visible switch link to the other route. Keep the return path legible and easy to reach.
- Use a flat white page surface, the existing monochrome tokens, square controls, and quiet hairline separators. Form controls use the stronger input boundary token, not the decorative hairline.
- Keep the content order unchanged on mobile. At 375px, use the shared page gutter and let the form fill the available width without horizontal scrolling.

## Form behavior

- Login fields: email and password. Registration fields: full name, email, optional phone, and password. Use visible labels; placeholders may show examples but never replace labels.
- Set appropriate input types and autocomplete (`email`, `name`, `tel`, `current-password`, and `new-password`). Permit password-manager use and paste.
- Keep the submit button full-width or otherwise easy to identify, at least 44px high, with visible focus and disabled/pending semantics. Give the pending button a concise text label such as “Đang đăng nhập…”.
- Show every field error beside its field and associate it with the input using `aria-describedby`. When submit produces multiple validation errors, put a linked error summary before the fields, retain each inline error, mark invalid inputs with `aria-invalid`, and move focus to the summary. Summary links move focus to the matching field. For one invalid field, focus that field directly. Use a form-level message for errors that cannot be assigned to a field; keep all error text visible without relying on color alone.
- Show one neutral message for invalid login credentials. Explain a locked account without exposing account details. Map duplicate email/phone registration errors to the related field; keep network/server errors recoverable with the entered values intact.
- On successful registration or login, establish the returned session and continue to the account area. The registration role is always customer and is not a user-selectable control.
- Do not show a password-reset link or flow; reset-by-email is outside this slice.

## States and accessibility

- Define idle, invalid input, submitting, API failure, and successful navigation states. Prevent duplicate submission while pending and restore the form after a recoverable failure.
- Associate labels, helper text, and errors with their inputs. Announce the submitted error summary accessibly, and do not move focus while the user is typing or before submitting.
- Preserve keyboard order and visible focus. Controls have at least 44×44px hit targets with at least 8px separation.
- Keep sentence-case Vietnamese copy and use the MASTER typography/tokens. Do not introduce another font, chromatic accent, rounded card, shadow, or custom token.
- Verify Vietnamese glyph rendering and no overflow at 375px, 768px, 1024px, 1100px, and 1440px.

## CLI reconciliation

The `ui-ux-pro-max` aggregate search returned a product-demo pattern, teal/orange colors, and Atkinson Hyperlegible. Those recommendations conflict with the approved Threadline MASTER and are not adopted. The useful minimalism and accessible-form guidance is represented above; all other decisions inherit MASTER.
