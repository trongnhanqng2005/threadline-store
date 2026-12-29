<?php

declare(strict_types=1);

namespace App\Modules\Auth\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Core\Security\TokenService;
use App\Core\Validation\AuthInputValidator;
use App\Core\Validation\CharacterLength;
use App\Modules\Auth\Repository\AuthRepository;
use PDOException;

final readonly class AuthService
{
    public function __construct(private AuthRepository $repository, private TokenService $tokens)
    {
    }

    public function register(array $input): array
    {
        $fields = $this->validateProfile($input, true);
        $fields['phone'] ??= null;
        $password = $input['password'] ?? null;
        if (!AuthInputValidator::isValidRegistrationPassword($password)) {
            throw new ValidationException(['password' => ['password phải có ít nhất 8 ký tự và tối đa 72 byte.']]);
        }
        $fields['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        $fields['role_id'] = $this->repository->customerRoleId();
        try {
            $id = $this->repository->create($fields);
        } catch (PDOException $exception) {
            $this->throwUniqueConflict($exception);
            throw $exception;
        }
        $user = $this->repository->findById($id);
        return ['user' => $this->profile($user), ...$this->tokens->issue($id)];
    }

    public function login(array $input): array
    {
        $email = $input['email'] ?? null;
        $password = $input['password'] ?? null;
        $errors = [];
        if (!is_string($email) || !AuthInputValidator::isValidEmail($email)) {
            $errors['email'][] = 'email không hợp lệ.';
        }
        if (!is_string($password) || $password === '') {
            $errors['password'][] = 'password là bắt buộc.';
        }
        if (array_key_exists('remember_me', $input) && !is_bool($input['remember_me'])) {
            $errors['remember_me'][] = 'remember_me phải là boolean.';
        }
        if ($errors !== []) {
            throw new ValidationException($errors);
        }
        $user = $this->repository->findByEmail(AuthInputValidator::normalizeEmail($email));
        if ($user === null || !password_verify($password, $user['password_hash'])) {
            throw new ApiException(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
        }
        if ($user['status'] === 'locked') {
            throw new ApiException(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.');
        }
        return ['user' => $this->profile($user), ...$this->tokens->issue((string) $user['id'], $input['remember_me'] ?? false)];
    }

    public function profile(array $user): array
    {
        return [
            'id' => (string) $user['id'],
            'full_name' => $user['full_name'],
            'email' => $user['email'],
            'phone' => $user['phone'],
            'role_code' => $user['role_code'],
            'status' => $user['status'],
            'created_at' => (new \DateTimeImmutable(
                (string) $user['created_at'],
                new \DateTimeZone('Asia/Ho_Chi_Minh'),
            ))->format(DATE_ATOM),
        ];
    }

    public function updateProfile(string $id, array $input): array
    {
        $fields = $this->validateProfile($input, false);
        if ($fields === []) {
            throw new ValidationException(['body' => ['Cần gửi ít nhất một trường có thể cập nhật.']]);
        }
        try {
            $this->repository->updateProfile($id, $fields);
        } catch (PDOException $exception) {
            $this->throwUniqueConflict($exception);
            throw $exception;
        }
        $updated = $this->profile($this->repository->findById($id));
        return array_intersect_key($updated, array_flip(['id', 'full_name', 'email', 'phone']));
    }

    private function validateProfile(array $input, bool $required): array
    {
        $errors = [];
        $fields = [];
        $allowed = $required ? ['full_name', 'email', 'phone', 'password'] : ['full_name', 'email', 'phone'];
        foreach (array_keys($input) as $key) {
            if (!in_array($key, $allowed, true)) {
                $errors[$key][] = "$key không được hỗ trợ.";
            }
        }
        foreach (['full_name', 'email'] as $field) {
            if ($required && !array_key_exists($field, $input)) {
                $errors[$field][] = "$field là bắt buộc.";
                continue;
            }
            if (!array_key_exists($field, $input)) {
                continue;
            }
            $value = $input[$field];
            $max = $field === 'full_name' ? 120 : 150;
            if (!is_string($value) || CharacterLength::of($value) === null
                || trim($value) === '' || CharacterLength::of(trim($value)) > $max) {
                $errors[$field][] = "$field phải là chuỗi không rỗng, tối đa $max ký tự.";
            } elseif ($field === 'email' && !AuthInputValidator::isValidEmail($value)) {
                $errors[$field][] = 'email không hợp lệ.';
            } else {
                $fields[$field] = trim($value);
            }
        }
        if (array_key_exists('phone', $input)) {
            $phone = $input['phone'];
            if ($phone !== null && (!is_string($phone) || CharacterLength::of($phone) === null
                || trim($phone) === '' || CharacterLength::of(trim($phone)) > 20)) {
                $errors['phone'][] = 'phone phải là null hoặc chuỗi tối đa 20 ký tự.';
            } else {
                $fields['phone'] = is_string($phone) ? trim($phone) : null;
            }
        }
        if ($errors !== []) {
            throw new ValidationException($errors);
        }
        return $fields;
    }

    private function throwUniqueConflict(PDOException $exception): void
    {
        $code = $this->repository->uniqueConflict($exception);
        if ($code !== null) {
            throw new ApiException(409, $code, $code === 'DUPLICATE_EMAIL' ? 'Email đã được sử dụng.' : 'Số điện thoại đã được sử dụng.');
        }
    }
}
