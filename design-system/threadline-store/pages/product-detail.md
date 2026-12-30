# Product Detail — Page Override

**Inherits:** ../MASTER.md
**Scope:** Product detail and variant selection.

## Page composition

- Desktop uses a large photo gallery beside a compact purchase/information column. Keep the image as the primary visual and the purchase facts easy to scan.
- Mobile stacks the gallery before purchase controls. Keep the current variant, price, size action, and purchase action reachable without horizontal scrolling.
- Show SKU, price, and stock state near the controls. Use tabular numerals for price and SKU facts.
- Include concise material, fit, and 7-day exchange information in a readable section below the purchase controls.

## Variant and size rules

- Render swatches from actual API variant colors with accessible color names and a selected-state indicator separate from color.
- Selecting a color updates to the matching image set already supplied by the product/variant detail response. Do not create one request per swatch.
- Use square rectangular size buttons, with at least 44×44px targets and a visible focus state.
- A known size with zero stock remains selectable so SKU, price, and stock facts can be read. Show it crossed out with a textual “Hết hàng” state; disable purchase while its stock is zero.
- A truly inactive/unavailable size is crossed out, semantically disabled, and labeled “Không khả dụng”. Stock status must not be conveyed by color alone.
- Keep the add-to-cart action truthful to currently available application behavior and selected variant state; it stays disabled when the selected variant is out of stock.
- For staff/admin, disable add-to-cart and show the exact explanation “Tài khoản quản trị không dùng giỏ hàng khách hàng”. If the API returns 403, show that authorization explanation separately from 409 stock conflicts.

## Gallery rules

- Use the requested photorealistic ImageGen product/demo photos with consistent portrait 3:4 framing and reserved dimensions. Mark these as synthetic demo assets; use verified SKU photography for production product claims.
- Keep the first view sharp and uncluttered. Avoid floating labels over the garment and avoid heavy frames/shadows.
- If the API supplies only one image for a variant, show that image without implying more gallery content.

## CLI interpretation

The page query returned a generic Hero + Features + CTA pattern and a Rubik/Nunito Sans pairing. Those are not adopted. The detail page follows the existing product/variant API and the shared editorial system; product facts and variant controls take priority over a generic marketing hero.

## UX evidence for purchase feedback

- CLI UX query `disabled purchase button error feedback` returned clear nearby error feedback and recovery guidance; retain visible disabled feedback for staff/admin and distinguish API authorization from stock conflict.
- CLI React query `React async mutation error status` supports catching async errors and surfacing their distinct statuses.
- Acceptance: staff/admin cannot activate add-to-cart and see the exact message above; a 403 shows the same authorization message, a 409 identifies stock change, and other failures remain retryable without being described as stock errors.
