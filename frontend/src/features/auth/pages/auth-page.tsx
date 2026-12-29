import { useEffect, useState, type FormEvent } from "react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { FieldErrorSummary, getFieldErrors, type FieldErrors } from "@/components/forms/field-error-summary";
import { ApiError } from "@/lib/api-client";
import { codePointLength, utf8ByteLength } from "@/lib/text-length";
import { login, register } from "@/features/auth/api";
import { useAuth } from "@/features/auth/auth-context";

type AuthMode = "login" | "register";
type AuthValues = { full_name: string; email: string; phone: string; password: string };

const fieldLabels: Record<string, string> = {
  full_name: "Họ và tên",
  email: "Email",
  phone: "Số điện thoại",
  password: "Mật khẩu",
};

function accountDestination() {
  const requested = new URLSearchParams(window.location.search).get("next");
  return requested === "/account" || requested?.startsWith("/account/")
    ? requested
    : "/account";
}

function validate(values: AuthValues, mode: AuthMode): FieldErrors {
  const errors: FieldErrors = {};
  if (mode === "register" && !values.full_name.trim()) errors.full_name = "Nhập họ và tên.";
  else if (mode === "register" && codePointLength(values.full_name.trim()) > 120) errors.full_name = "Họ và tên tối đa 120 ký tự.";
  if (!values.email.trim()) errors.email = "Nhập email.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = "Nhập email hợp lệ.";
  else if (codePointLength(values.email.trim()) > 150) errors.email = "Email tối đa 150 ký tự.";
  if (mode === "register" && codePointLength(values.phone.trim()) > 20) errors.phone = "Số điện thoại tối đa 20 ký tự.";
  if (!values.password) errors.password = "Nhập mật khẩu.";
  else if (mode === "register" && codePointLength(values.password) < 8) errors.password = "Mật khẩu cần ít nhất 8 ký tự.";
  else if (mode === "register" && utf8ByteLength(values.password) > 72) errors.password = "Mật khẩu tối đa 72 byte UTF-8.";
  return errors;
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const auth = useAuth();
  const [values, setValues] = useState<AuthValues>({ full_name: "", email: "", phone: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const loggedOut = new URLSearchParams(window.location.search).get("logged_out") === "1";
  const logoutUnconfirmed = new URLSearchParams(window.location.search).get("server_unconfirmed") === "1";
  const fields = mode === "register" ? ["full_name", "email", "phone", "password"] : ["email", "password"];

  useEffect(() => {
    if (auth.status === "authenticated") window.location.replace(accountDestination());
  }, [auth.status]);

  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget, errors, formError]);

  function updateField(field: keyof AuthValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    setFormError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors = validate(values, mode);
    setErrors(validationErrors);
    setFormError(null);
    const invalidFields = Object.keys(validationErrors);
    if (invalidFields.length > 0) {
      setFocusTarget(invalidFields.length > 1 ? "form-error-summary" : `${invalidFields[0]}-input`);
      return;
    }

    setPending(true);
    try {
      if (mode === "register") {
        await auth.authenticate(() =>
          register({
            full_name: values.full_name.trim(),
            email: values.email.trim(),
            phone: values.phone.trim() || null,
            password: values.password,
          }),
        );
      } else {
        await auth.authenticate(() => login({ email: values.email.trim(), password: values.password }));
      }
    } catch (error) {
      let nextErrors: FieldErrors = {};
      let nextFormError = "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
      if (error instanceof ApiError) {
        const mapped = getFieldErrors(error, fields);
        nextErrors = mapped.fieldErrors;
        if (error.code === "DUPLICATE_EMAIL") nextErrors.email = "Email đã được sử dụng.";
        if (error.code === "DUPLICATE_PHONE") nextErrors.phone = "Số điện thoại đã được sử dụng.";
        if (error.code === "INVALID_CREDENTIALS") nextFormError = "Email hoặc mật khẩu không đúng.";
        else if (error.code === "ACCOUNT_LOCKED") nextFormError = "Tài khoản đang bị khóa. Vui lòng liên hệ cửa hàng để được hỗ trợ.";
        else if (error.code === "DUPLICATE_EMAIL" || error.code === "DUPLICATE_PHONE") nextFormError = "";
        else if (mapped.formError) nextFormError = mapped.formError;
        else if (error.code === "VALIDATION_ERROR") nextFormError = "Kiểm tra lại thông tin đã nhập.";
        else if (error.status >= 500) nextFormError = "Cửa hàng đang gặp sự cố. Vui lòng thử lại sau.";
      }
      setErrors(nextErrors);
      setFormError(nextFormError || null);
      const invalidFields = Object.keys(nextErrors);
      if (invalidFields.length > 0) {
        setFocusTarget(invalidFields.length > 1 ? "form-error-summary" : `${invalidFields[0]}-input`);
      } else {
        setFocusTarget("auth-form-error");
      }
    } finally {
      setPending(false);
    }
  }

  const title = mode === "login" ? "Đăng nhập" : "Tạo tài khoản";
  const submitLabel = mode === "login" ? "Đăng nhập" : "Tạo tài khoản";
  const switchHref = mode === "login" ? "/register" : "/login";

  return (
    <StorefrontLayout>
      <section className="mx-auto w-full max-w-md py-12 sm:py-16 lg:py-20">
        <header className="mb-8 text-center sm:mb-10">
          <h1 className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {mode === "login" ? "Tiếp tục với tài khoản Threadline của bạn." : "Tạo tài khoản để quản lý thông tin và địa chỉ nhận hàng."}
          </p>
        </header>

        {auth.status === "loading" || auth.status === "authenticating" || auth.status === "authenticated" ? (
          <p role="status" className="py-8 text-center text-sm text-muted-foreground">Đang kiểm tra phiên đăng nhập…</p>
        ) : auth.status === "locked" ? (
          <div role="alert" className="border border-destructive px-4 py-4 text-sm">
            Tài khoản đang bị khóa. Vui lòng liên hệ cửa hàng để được hỗ trợ.
          </div>
        ) : auth.status === "unavailable" ? (
          <div role="alert" className="border border-destructive px-4 py-4 text-sm">
            Chưa thể xác minh phiên đăng nhập. <button type="button" className="underline underline-offset-2" onClick={auth.retryCurrentUser}>Thử lại</button>
          </div>
        ) : (
          <>
            {loggedOut ? <p role="status" className="mb-5 border-y border-border-subtle py-3 text-sm">{logoutUnconfirmed ? "Đã đăng xuất khỏi phiên này. Máy chủ chưa xác nhận yêu cầu." : "Đã đăng xuất."}</p> : null}
            <form noValidate onSubmit={submit} className="space-y-5">
              <FieldErrorSummary errors={errors} labels={fieldLabels} />
              {formError ? <p id="auth-form-error" role="alert" tabIndex={-1} className="border border-destructive px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-ring">{formError}</p> : null}

              {mode === "register" ? (
                <div className="space-y-2">
                  <label htmlFor="full_name-input" className="block text-sm font-medium">Họ và tên</label>
                  <input
                    id="full_name-input"
                    name="full_name"
                    type="text"
                    autoComplete="name"
                    value={values.full_name}
                    onChange={(event) => updateField("full_name", event.target.value)}
                    aria-invalid={Boolean(errors.full_name)}
                    aria-describedby={errors.full_name ? "full_name-error" : undefined}
                    className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                  {errors.full_name ? <p id="full_name-error" className="text-sm text-destructive">{errors.full_name}</p> : null}
                </div>
              ) : null}

              <div className="space-y-2">
                <label htmlFor="email-input" className="block text-sm font-medium">Email</label>
                <input
                  id="email-input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={values.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
                {errors.email ? <p id="email-error" className="text-sm text-destructive">{errors.email}</p> : null}
              </div>

              {mode === "register" ? (
                <div className="space-y-2">
                  <label htmlFor="phone-input" className="block text-sm font-medium">Số điện thoại <span className="font-normal text-muted-foreground">(không bắt buộc)</span></label>
                  <input
                    id="phone-input"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={values.phone}
                    onChange={(event) => updateField("phone", event.target.value)}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? "phone-error" : undefined}
                    className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                  {errors.phone ? <p id="phone-error" className="text-sm text-destructive">{errors.phone}</p> : null}
                </div>
              ) : null}

              <div className="space-y-2">
                <label htmlFor="password-input" className="block text-sm font-medium">Mật khẩu</label>
                <input
                  id="password-input"
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={values.password}
                  onChange={(event) => updateField("password", event.target.value)}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={[mode === "register" ? "password-hint" : null, errors.password ? "password-error" : null].filter(Boolean).join(" ") || undefined}
                  className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
                {mode === "register" ? <p id="password-hint" className="text-xs text-muted-foreground">Dùng ít nhất 8 ký tự; giới hạn 72 byte UTF-8.</p> : null}
                {errors.password ? <p id="password-error" className="text-sm text-destructive">{errors.password}</p> : null}
              </div>

              <button
                type="submit"
                disabled={pending}
                className="inline-flex min-h-11 w-full items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-[var(--color-ink-600)] disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? (mode === "login" ? "Đang đăng nhập…" : "Đang tạo tài khoản…") : submitLabel}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              {mode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
              <a href={switchHref} className="font-medium text-foreground underline underline-offset-4">{mode === "login" ? "Tạo tài khoản" : "Đăng nhập"}</a>
            </p>
          </>
        )}
      </section>
    </StorefrontLayout>
  );
}
