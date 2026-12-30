import { useEffect, useState, type FormEvent } from "react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { FieldErrorSummary, getFieldErrors, type FieldErrors } from "@/components/forms/field-error-summary";
import { ApiError } from "@/lib/api-client";
import { codePointLength } from "@/lib/text-length";
import { AccountLayout } from "@/features/account/components/account-layout";
import { updateCurrentUser } from "@/features/auth/api";
import { useAuth } from "@/features/auth/auth-context";

type ProfileValues = { full_name: string; email: string; phone: string };
const labels = { full_name: "Họ và tên", email: "Email", phone: "Số điện thoại" };

export function ProfilePage() {
  const auth = useAuth();
  const [values, setValues] = useState<ProfileValues>({ full_name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);

  useEffect(() => {
    setValues({
      full_name: auth.user?.full_name ?? "",
      email: auth.user?.email ?? "",
      phone: auth.user?.phone ?? "",
    });
  }, [auth.user]);

  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget, errors, formError]);

  function updateField(field: keyof ProfileValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    setFormError(null);
    setNotice(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors = {};
    const fullName = values.full_name.trim();
    if (fullName === "") nextErrors.full_name = "Họ và tên là bắt buộc.";
    else if (codePointLength(fullName) > 120) nextErrors.full_name = "Họ và tên tối đa 120 ký tự.";
    if (!values.email.trim()) nextErrors.email = "Nhập email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()) || codePointLength(values.email.trim()) > 150) nextErrors.email = "Nhập email hợp lệ, tối đa 150 ký tự.";
    if (codePointLength(values.phone.trim()) > 20) nextErrors.phone = "Số điện thoại tối đa 20 ký tự.";
    setErrors(nextErrors);
    setFormError(null);
    setNotice(null);
    const invalidFields = Object.keys(nextErrors);
    if (invalidFields.length > 0) {
      setFocusTarget(invalidFields.length > 1 ? "form-error-summary" : `${invalidFields[0]}-input`);
      return;
    }

    setPending(true);
    try {
      const updated = await updateCurrentUser({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        phone: values.phone.trim() || null,
      });
      auth.updateUser(updated);
      setNotice("Đã lưu hồ sơ.");
    } catch (error) {
      let nextFormError = "Không thể lưu hồ sơ. Vui lòng thử lại.";
      let fieldErrors: FieldErrors = {};
      if (error instanceof ApiError) {
        const mapped = getFieldErrors(error, Object.keys(labels));
        fieldErrors = mapped.fieldErrors;
        if (error.code === "DUPLICATE_EMAIL") fieldErrors.email = "Email đã được sử dụng.";
        if (error.code === "DUPLICATE_PHONE") fieldErrors.phone = "Số điện thoại đã được sử dụng.";
        if (error.code === "DUPLICATE_EMAIL" || error.code === "DUPLICATE_PHONE") nextFormError = "";
        else if (mapped.formError) nextFormError = mapped.formError;
        else if (error.code === "VALIDATION_ERROR") nextFormError = "Kiểm tra lại thông tin đã nhập.";
        else if (error.status >= 500) nextFormError = "Cửa hàng đang gặp sự cố. Vui lòng thử lại sau.";
      }
      setErrors(fieldErrors);
      setFormError(nextFormError || null);
      const fieldsWithErrors = Object.keys(fieldErrors);
      if (fieldsWithErrors.length > 0) {
        setFocusTarget(fieldsWithErrors.length > 1 ? "form-error-summary" : `${fieldsWithErrors[0]}-input`);
      } else {
        setFocusTarget("profile-form-error");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <StorefrontLayout>
      <AccountLayout active="profile">
        <div className="max-w-2xl">
          <header className="mb-8">
            <h2 className="font-display text-2xl leading-tight tracking-tight sm:text-3xl">Hồ sơ cá nhân</h2>
            <p className="mt-2 text-sm text-muted-foreground">Cập nhật thông tin liên hệ của bạn.</p>
            <p className="mt-3 text-sm">Vai trò: <span className="font-medium">{auth.user?.role_code === "admin" ? "Quản trị viên" : auth.user?.role_code === "staff" ? "Nhân viên" : "Khách hàng"}</span></p>
          </header>
          {notice ? <p role="status" className="mb-5 border-y border-border-subtle py-3 text-sm">{notice}</p> : null}
          <form noValidate onSubmit={submit} className="space-y-5">
            <FieldErrorSummary errors={errors} labels={labels} />
            {formError ? <p id="profile-form-error" role="alert" tabIndex={-1} className="border border-destructive px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-ring">{formError}</p> : null}

            <div className="space-y-2">
              <label htmlFor="full_name-input" className="block text-sm font-medium">Họ và tên</label>
              <input id="full_name-input" name="full_name" autoComplete="name" required value={values.full_name} onChange={(event) => updateField("full_name", event.target.value)} aria-invalid={Boolean(errors.full_name)} aria-describedby={errors.full_name ? "full_name-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
              {errors.full_name ? <p id="full_name-error" className="text-sm text-destructive">{errors.full_name}</p> : null}
            </div>

            <div className="space-y-2">
              <label htmlFor="email-input" className="block text-sm font-medium">Email</label>
              <input id="email-input" name="email" type="email" autoComplete="email" required value={values.email} onChange={(event) => updateField("email", event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
              {errors.email ? <p id="email-error" className="text-sm text-destructive">{errors.email}</p> : null}
            </div>

            <div className="space-y-2">
              <label htmlFor="phone-input" className="block text-sm font-medium">Số điện thoại <span className="font-normal text-muted-foreground">(không bắt buộc)</span></label>
              <input id="phone-input" name="phone" type="tel" autoComplete="tel" value={values.phone} onChange={(event) => updateField("phone", event.target.value)} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "phone-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
              {errors.phone ? <p id="phone-error" className="text-sm text-destructive">{errors.phone}</p> : null}
            </div>

            <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-[var(--color-ink-600)] disabled:cursor-wait disabled:opacity-70">
              {pending ? "Đang lưu…" : "Lưu hồ sơ"}
            </button>
          </form>
        </div>
      </AccountLayout>
    </StorefrontLayout>
  );
}
