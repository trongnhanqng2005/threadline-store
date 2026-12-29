import { useEffect, useState, type FormEvent } from "react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { FieldErrorSummary, getFieldErrors, type FieldErrors } from "@/components/forms/field-error-summary";
import { ApiError } from "@/lib/api-client";
import { codePointLength } from "@/lib/text-length";
import { AccountLayout } from "@/features/account/components/account-layout";
import { createAddress, deleteAddress, listAddresses, setAddressDefault, updateAddress } from "@/features/account/api";
import type { ApiPagination, CustomerAddress, CustomerAddressInput } from "@/types/api";

type AddressValues = Omit<CustomerAddressInput, "district"> & { district: string };
type AddressField = keyof AddressValues;

const labels: Record<AddressField, string> = {
  recipient_name: "Người nhận",
  recipient_phone: "Số điện thoại nhận hàng",
  province: "Tỉnh hoặc thành phố",
  district: "Quận hoặc huyện",
  ward: "Phường hoặc xã",
  street_address: "Địa chỉ cụ thể",
  is_default: "Địa chỉ mặc định",
};

const blankValues: AddressValues = {
  recipient_name: "",
  recipient_phone: "",
  province: "",
  district: "",
  ward: "",
  street_address: "",
  is_default: false,
};

function valuesFromAddress(address: CustomerAddress | null): AddressValues {
  return address ? {
    recipient_name: address.recipient_name,
    recipient_phone: address.recipient_phone,
    province: address.province,
    district: address.district ?? "",
    ward: address.ward,
    street_address: address.street_address,
    is_default: address.is_default,
  } : blankValues;
}

function addressErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status >= 500) return "Cửa hàng đang gặp sự cố. Vui lòng thử lại sau.";
  if (error instanceof ApiError && error.code === "NOT_FOUND") return "Địa chỉ không còn tồn tại. Hãy tải lại danh sách.";
  return "Không thể tải hoặc cập nhật địa chỉ. Vui lòng thử lại.";
}

function validate(values: AddressValues): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of ["recipient_name", "recipient_phone", "province", "ward", "street_address"] as const) {
    const value = values[field].trim();
    if (!value) errors[field] = "Trường này là bắt buộc.";
  }
  if (codePointLength(values.recipient_name.trim()) > 120) errors.recipient_name = "Tên người nhận tối đa 120 ký tự.";
  if (codePointLength(values.recipient_phone.trim()) > 20) errors.recipient_phone = "Số điện thoại tối đa 20 ký tự.";
  if (codePointLength(values.province.trim()) > 100) errors.province = "Tên tỉnh hoặc thành phố tối đa 100 ký tự.";
  if (codePointLength(values.district.trim()) > 100) errors.district = "Tên quận hoặc huyện tối đa 100 ký tự.";
  if (codePointLength(values.ward.trim()) > 100) errors.ward = "Tên phường hoặc xã tối đa 100 ký tự.";
  if (codePointLength(values.street_address.trim()) > 255) errors.street_address = "Địa chỉ cụ thể tối đa 255 ký tự.";
  return errors;
}

function AddressForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: CustomerAddress | null;
  onSave: (input: CustomerAddressInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<AddressValues>(() => valuesFromAddress(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget, errors, formError]);

  function updateField(field: AddressField, value: string | boolean) {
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
    const nextErrors = validate(values);
    setErrors(nextErrors);
    setFormError(null);
    const invalidFields = Object.keys(nextErrors);
    if (invalidFields.length > 0) {
      setFocusTarget(invalidFields.length > 1 ? "form-error-summary" : `${invalidFields[0]}-input`);
      return;
    }

    setPending(true);
    try {
      await onSave({
        recipient_name: values.recipient_name.trim(),
        recipient_phone: values.recipient_phone.trim(),
        province: values.province.trim(),
        district: values.district.trim() || null,
        ward: values.ward.trim(),
        street_address: values.street_address.trim(),
        is_default: values.is_default,
      });
    } catch (error) {
      const mapped = error instanceof ApiError
        ? getFieldErrors(error, Object.keys(labels))
        : { fieldErrors: {}, formError: null };
      setErrors(mapped.fieldErrors);
      setFormError(mapped.formError ?? addressErrorMessage(error));
      const fieldsWithErrors = Object.keys(mapped.fieldErrors);
      if (fieldsWithErrors.length > 0) {
        setFocusTarget(fieldsWithErrors.length > 1 ? "form-error-summary" : `${fieldsWithErrors[0]}-input`);
      } else {
        setFocusTarget("address-form-error");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5 border-y border-border-subtle py-6">
      <header>
        <h3 className="font-display text-xl leading-tight">{initial ? "Sửa địa chỉ" : "Thêm địa chỉ"}</h3>
        <p className="mt-2 text-sm text-muted-foreground">Quận hoặc huyện không bắt buộc. Để trống nếu địa chỉ của bạn không có thông tin này.</p>
      </header>
      <FieldErrorSummary errors={errors} labels={labels} />
      {formError ? <p id="address-form-error" role="alert" tabIndex={-1} className="border border-destructive px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-ring">{formError}</p> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="recipient_name-input" className="block text-sm font-medium">Người nhận</label>
          <input id="recipient_name-input" name="recipient_name" autoComplete="name" value={values.recipient_name} onChange={(event) => updateField("recipient_name", event.target.value)} aria-invalid={Boolean(errors.recipient_name)} aria-describedby={errors.recipient_name ? "recipient_name-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
          {errors.recipient_name ? <p id="recipient_name-error" className="text-sm text-destructive">{errors.recipient_name}</p> : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="recipient_phone-input" className="block text-sm font-medium">Số điện thoại nhận hàng</label>
          <input id="recipient_phone-input" name="recipient_phone" type="tel" autoComplete="tel" value={values.recipient_phone} onChange={(event) => updateField("recipient_phone", event.target.value)} aria-invalid={Boolean(errors.recipient_phone)} aria-describedby={errors.recipient_phone ? "recipient_phone-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
          {errors.recipient_phone ? <p id="recipient_phone-error" className="text-sm text-destructive">{errors.recipient_phone}</p> : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="province-input" className="block text-sm font-medium">Tỉnh hoặc thành phố</label>
          <input id="province-input" name="province" autoComplete="address-level1" value={values.province} onChange={(event) => updateField("province", event.target.value)} aria-invalid={Boolean(errors.province)} aria-describedby={errors.province ? "province-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
          {errors.province ? <p id="province-error" className="text-sm text-destructive">{errors.province}</p> : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="district-input" className="block text-sm font-medium">Quận hoặc huyện <span className="font-normal text-muted-foreground">(không bắt buộc)</span></label>
          <input id="district-input" name="district" autoComplete="address-level2" value={values.district} onChange={(event) => updateField("district", event.target.value)} aria-invalid={Boolean(errors.district)} aria-describedby={errors.district ? "district-error" : "district-hint"} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
          {errors.district ? <p id="district-error" className="text-sm text-destructive">{errors.district}</p> : <p id="district-hint" className="text-xs text-muted-foreground">Để trống nếu địa chỉ không có quận hoặc huyện.</p>}
        </div>
        <div className="space-y-2">
          <label htmlFor="ward-input" className="block text-sm font-medium">Phường hoặc xã</label>
          <input id="ward-input" name="ward" autoComplete="address-level3" value={values.ward} onChange={(event) => updateField("ward", event.target.value)} aria-invalid={Boolean(errors.ward)} aria-describedby={errors.ward ? "ward-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
          {errors.ward ? <p id="ward-error" className="text-sm text-destructive">{errors.ward}</p> : null}
        </div>
        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="street_address-input" className="block text-sm font-medium">Địa chỉ cụ thể</label>
          <input id="street_address-input" name="street_address" autoComplete="street-address" value={values.street_address} onChange={(event) => updateField("street_address", event.target.value)} aria-invalid={Boolean(errors.street_address)} aria-describedby={errors.street_address ? "street_address-error" : undefined} className="min-h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
          {errors.street_address ? <p id="street_address-error" className="text-sm text-destructive">{errors.street_address}</p> : null}
        </div>
      </div>
      <div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" name="is_default" checked={values.is_default} onChange={(event) => updateField("is_default", event.target.checked)} className="size-5 accent-[var(--color-ink-900)]" />
          Đặt làm địa chỉ mặc định
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-[var(--color-ink-600)] disabled:cursor-wait disabled:opacity-70">
          {pending ? "Đang lưu…" : initial ? "Lưu địa chỉ" : "Thêm địa chỉ"}
        </button>
        <button type="button" disabled={pending} onClick={onCancel} className="inline-flex min-h-11 items-center justify-center border border-input bg-background px-5 text-sm font-medium hover:bg-secondary disabled:opacity-70">Hủy</button>
      </div>
    </form>
  );
}

const emptyPagination: ApiPagination = { page: 1, limit: 20, total: 0, total_pages: 0 };

export function AddressesPage() {
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [pagination, setPagination] = useState<ApiPagination>(emptyPagination);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerAddress | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    listAddresses(page, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setAddresses(result.addresses);
        setPagination(result.pagination);
        if (result.pagination.total_pages > 0 && page > result.pagination.total_pages) setPage(result.pagination.total_pages);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(addressErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, reloadKey]);

  async function saveAddress(input: CustomerAddressInput) {
    if (editing) await updateAddress(String(editing.id), input);
    else await createAddress(input);
    setFormOpen(false);
    setEditing(null);
    setNotice(editing ? "Đã cập nhật địa chỉ." : "Đã thêm địa chỉ.");
    setMutationError(null);
    setReloadKey((current) => current + 1);
  }

  async function changeDefault(address: CustomerAddress) {
    const id = String(address.id);
    setBusyId(id);
    setMutationError(null);
    setNotice(null);
    try {
      if (address.is_default) await updateAddress(id, { is_default: false });
      else await setAddressDefault(id);
      setNotice(address.is_default ? "Đã bỏ chọn địa chỉ mặc định." : "Đã cập nhật địa chỉ mặc định.");
      setReloadKey((current) => current + 1);
    } catch (error) {
      setMutationError(addressErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  async function removeAddress(id: string) {
    setBusyId(id);
    setMutationError(null);
    setNotice(null);
    try {
      await deleteAddress(id);
      setDeleteId(null);
      setNotice("Đã xóa địa chỉ.");
      if (addresses.length === 1 && page > 1) setPage((current) => current - 1);
      else setReloadKey((current) => current + 1);
    } catch (error) {
      setMutationError(addressErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  function startAdd() {
    setEditing(null);
    setFormOpen(true);
    setNotice(null);
    setMutationError(null);
  }

  function startEdit(address: CustomerAddress) {
    setEditing(address);
    setFormOpen(true);
    setNotice(null);
    setMutationError(null);
  }

  return (
    <StorefrontLayout>
      <AccountLayout active="addresses">
        <div className="max-w-3xl">
          <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl leading-tight tracking-tight sm:text-3xl">Sổ địa chỉ</h2>
              <p className="mt-2 text-sm text-muted-foreground">Quản lý địa chỉ nhận hàng của bạn.</p>
            </div>
            {!formOpen ? (
              <button type="button" onClick={startAdd} className="inline-flex min-h-11 items-center justify-center border border-input bg-background px-4 text-sm font-medium transition-colors duration-200 hover:bg-secondary">Thêm địa chỉ</button>
            ) : null}
          </header>

          {notice ? <p role="status" className="mb-5 border-y border-border-subtle py-3 text-sm">{notice}</p> : null}
          {mutationError ? <p role="alert" className="mb-5 border border-destructive px-4 py-3 text-sm">{mutationError}</p> : null}

          {formOpen ? (
            <AddressForm
              key={editing ? String(editing.id) : "new-address"}
              initial={editing}
              onSave={saveAddress}
              onCancel={() => { setFormOpen(false); setEditing(null); }}
            />
          ) : null}

          {loading ? <p role="status" className="py-8 text-sm text-muted-foreground">Đang tải địa chỉ…</p> : null}
          {loadError ? (
            <div role="alert" className="border-y border-border-subtle py-8">
              <p className="text-sm">{loadError}</p>
              <button type="button" onClick={() => setReloadKey((current) => current + 1)} className="mt-4 inline-flex min-h-11 items-center border border-input px-4 text-sm font-medium hover:bg-secondary">Tải lại</button>
            </div>
          ) : null}
          {!loading && !loadError && addresses.length === 0 && !formOpen ? (
            <div role="status" className="border-y border-border-subtle py-10">
              <h3 className="font-display text-xl">Chưa có địa chỉ nhận hàng</h3>
              <p className="mt-2 text-sm text-muted-foreground">Thêm địa chỉ để lưu thông tin nhận hàng cho lần sau.</p>
              <button type="button" onClick={startAdd} className="mt-5 inline-flex min-h-11 items-center bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[var(--color-ink-600)]">Thêm địa chỉ</button>
            </div>
          ) : null}

          {!loading && !loadError && addresses.length > 0 ? (
            <div className="divide-y divide-border-subtle border-y border-border-subtle">
              {addresses.map((address) => {
                const id = String(address.id);
                const addressLine = [address.street_address, address.ward, address.district, address.province].filter(Boolean).join(", ");
                return (
                  <article key={id} className="py-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <h3 className="font-medium">{address.recipient_name}</h3>
                          {address.is_default ? <span className="text-xs font-medium text-muted-foreground">Địa chỉ mặc định</span> : null}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{address.recipient_phone}</p>
                        <p className="mt-2 break-words text-sm leading-relaxed">{addressLine}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={busyId === id} onClick={() => startEdit(address)} className="inline-flex min-h-11 items-center border border-input px-3 text-sm hover:bg-secondary disabled:opacity-70">Sửa</button>
                        <button type="button" disabled={busyId === id} onClick={() => void changeDefault(address)} className="inline-flex min-h-11 items-center border border-input px-3 text-sm hover:bg-secondary disabled:cursor-wait disabled:opacity-70">
                          {busyId === id ? "Đang lưu…" : address.is_default ? "Bỏ chọn mặc định" : "Đặt làm mặc định"}
                        </button>
                        <button type="button" disabled={busyId === id} onClick={() => setDeleteId(id)} className="inline-flex min-h-11 items-center border border-input px-3 text-sm hover:bg-secondary disabled:opacity-70">Xóa</button>
                      </div>
                    </div>
                    {deleteId === id ? (
                      <div role="group" aria-label={`Xác nhận xóa địa chỉ của ${address.recipient_name}`} className="mt-4 flex flex-wrap items-center gap-3 border-t border-border-subtle pt-4">
                        <p className="mr-auto text-sm">Xóa địa chỉ này?</p>
                        <button type="button" disabled={busyId === id} onClick={() => void removeAddress(id)} className="inline-flex min-h-11 items-center bg-primary px-4 text-sm font-medium text-primary-foreground disabled:cursor-wait disabled:opacity-70">{busyId === id ? "Đang xóa…" : "Xác nhận xóa"}</button>
                        <button type="button" disabled={busyId === id} onClick={() => setDeleteId(null)} className="inline-flex min-h-11 items-center border border-input px-4 text-sm hover:bg-secondary">Hủy</button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : null}

          {!loading && !loadError && pagination.total_pages > 1 ? (
            <nav aria-label="Phân trang địa chỉ" className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">Trang {pagination.page} / {pagination.total_pages}</p>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="inline-flex min-h-11 items-center border border-input px-4 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">Trước</button>
                <button type="button" disabled={page >= pagination.total_pages} onClick={() => setPage((current) => current + 1)} className="inline-flex min-h-11 items-center border border-input px-4 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">Tiếp</button>
              </div>
            </nav>
          ) : null}
        </div>
      </AccountLayout>
    </StorefrontLayout>
  );
}
