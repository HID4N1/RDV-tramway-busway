/**
 * Input Validation Utilities
 * 
 * Provides validation schemas and functions using Yup for form validation.
 * This module provides type-safe validation for all user inputs.
 * 
 * Security Features:
 * - Input length validation
 * - Format validation
 * - Type validation
 * - Pattern matching
 * - Custom validation rules
 */

import * as yup from 'yup';

/**
 * Validation error messages (French)
 */
export const ValidationMessages = {
  REQUIRED: 'Ce champ est requis',
  USERNAME_REQUIRED: 'Le nom d\'utilisateur est requis',
  USERNAME_MIN: 'Le nom d\'utilisateur doit contenir au moins 3 caractères',
  USERNAME_MAX: 'Le nom d\'utilisateur ne peut pas dépasser 50 caractères',
  USERNAME_INVALID: 'Le nom d\'utilisateur ne peut contenir que des lettres, chiffres, tirets et underscores',
  PASSWORD_REQUIRED: 'Le mot de passe est requis',
  PASSWORD_MIN: 'Le mot de passe doit contenir au moins 6 caractères',
  PASSWORD_MAX: 'Le mot de passe ne peut pas dépasser 128 caractères',
  DESCRIPTION_REQUIRED: 'La description est requise',
  DESCRIPTION_MIN: 'La description doit contenir au moins 10 caractères',
  DESCRIPTION_MAX: 'La description ne peut pas dépasser 1000 caractères',
  NUMERO_SUPPORT_REQUIRED: 'Le numéro de support est requis',
  NUMERO_SUPPORT_FORMAT: 'Le numéro de support doit être au format valide (ex: 2-95600971)',
  TOTAL_INVALID: 'Le total doit être un nombre valide',
  TOTAL_MIN: 'Le total doit être positif',
  TOTAL_MAX: 'Le total ne peut pas dépasser 999999.99',
  MISSION_ID_REQUIRED: 'L\'ID de la mission est requis',
  MISSION_ID_INVALID: 'L\'ID de la mission n\'est pas valide',
};

/**
 * Username validation schema
 */
export const usernameSchema = yup
  .string()
  .required(ValidationMessages.USERNAME_REQUIRED)
  .min(3, ValidationMessages.USERNAME_MIN)
  .max(50, ValidationMessages.USERNAME_MAX)
  .matches(
    /^[a-zA-Z0-9_-]+$/,
    ValidationMessages.USERNAME_INVALID
  )
  .transform((value) => value?.trim());

/**
 * Password validation schema
 */
export const passwordSchema = yup
  .string()
  .required(ValidationMessages.PASSWORD_REQUIRED)
  .min(6, ValidationMessages.PASSWORD_MIN)
  .max(128, ValidationMessages.PASSWORD_MAX)
  .transform((value) => value.trim());

/**
 * Login credentials validation schema
 */
export const loginSchema = yup.object().shape({
  username: usernameSchema,
  password: passwordSchema,
});

/**
 * Description validation schema (for problem reports)
 */
export const descriptionSchema = yup
  .string()
  .required(ValidationMessages.DESCRIPTION_REQUIRED)
  .min(10, ValidationMessages.DESCRIPTION_MIN)
  .max(1000, ValidationMessages.DESCRIPTION_MAX)
  .transform((value) => value?.trim());

/**
 * Numero support validation schema
 * Format: 2-95600971 (number-number)
 */
export const numeroSupportSchema = yup
  .string()
  .required(ValidationMessages.NUMERO_SUPPORT_REQUIRED)
  .matches(
    /^\d{1,10}-\d{1,10}$/,
    ValidationMessages.NUMERO_SUPPORT_FORMAT
  )
  .transform((value) => value.trim().replace(/\s/g, ''));

/**
 * Total amount validation schema
 */
export const totalSchema = yup
  .number()
  .typeError(ValidationMessages.TOTAL_INVALID)
  .min(0, ValidationMessages.TOTAL_MIN)
  .max(999999.99, ValidationMessages.TOTAL_MAX)
  .transform((value, originalValue) => {
    if (typeof originalValue === 'string') {
      const parsed = parseFloat(originalValue.trim().replace(',', '.'));
      return isNaN(parsed) ? undefined : parsed;
    }
    return value;
  })
  .nullable()
  .optional();

/**
 * Receipt scanner input validation schema
 */
export const receiptScannerSchema = yup.object().shape({
  numeroSupport: numeroSupportSchema,
  total: totalSchema,
});

/**
 * Problem report validation schema
 */
export const problemReportSchema = yup.object().shape({
  missionId: yup
    .string()
    .required(ValidationMessages.MISSION_ID_REQUIRED)
    .matches(/^[0-9a-fA-F-]+$/, ValidationMessages.MISSION_ID_INVALID),
  description: descriptionSchema,
});

/**
 * Validates login credentials
 * 
 * @param credentials - Login credentials to validate
 * @returns Validation result
 */
export async function validateLogin(
  credentials: { username: string; password: string }
): Promise<{ isValid: boolean; errors?: Record<string, string> }> {
  try {
    await loginSchema.validate(credentials, { abortEarly: false });
    return { isValid: true };
  } catch (error) {
    if (error instanceof yup.ValidationError) {
      const errors: Record<string, string> = {};
      error.inner.forEach((err) => {
        if (err.path) {
          errors[err.path] = err.message;
        }
      });
      return { isValid: false, errors };
    }
    return { isValid: false, errors: { general: 'Validation error' } };
  }
}

/**
 * Validates description
 * 
 * @param description - Description to validate
 * @returns Validation result
 */
export async function validateDescription(
  description: string
): Promise<{ isValid: boolean; error?: string }> {
  try {
    await descriptionSchema.validate(description);
    return { isValid: true };
  } catch (error) {
    if (error instanceof yup.ValidationError) {
      return { isValid: false, error: error.message };
    }
    return { isValid: false, error: 'Validation error' };
  }
}

/**
 * Validates numero support
 * 
 * @param numeroSupport - Numero support to validate
 * @returns Validation result
 */
export async function validateNumeroSupport(
  numeroSupport: string
): Promise<{ isValid: boolean; error?: string }> {
  try {
    await numeroSupportSchema.validate(numeroSupport);
    return { isValid: true };
  } catch (error) {
    if (error instanceof yup.ValidationError) {
      return { isValid: false, error: error.message };
    }
    return { isValid: false, error: 'Validation error' };
  }
}

/**
 * Validates total amount
 * 
 * @param total - Total amount to validate (string or number)
 * @returns Validation result
 */
export async function validateTotal(
  total: string | number | undefined
): Promise<{ isValid: boolean; value?: number; error?: string }> {
  try {
    const validated = await totalSchema.validate(total);
    return { isValid: true, value: validated || undefined };
  } catch (error) {
    if (error instanceof yup.ValidationError) {
      return { isValid: false, error: error.message };
    }
    return { isValid: false, error: 'Validation error' };
  }
}

/**
 * Validates receipt scanner input
 * 
 * @param input - Receipt scanner input to validate
 * @returns Validation result
 */
export async function validateReceiptScanner(
  input: { numeroSupport: string; total?: string | number }
): Promise<{ isValid: boolean; errors?: Record<string, string> }> {
  try {
    await receiptScannerSchema.validate(input, { abortEarly: false });
    return { isValid: true };
  } catch (error) {
    if (error instanceof yup.ValidationError) {
      const errors: Record<string, string> = {};
      error.inner.forEach((err) => {
        if (err.path) {
          errors[err.path] = err.message;
        }
      });
      return { isValid: false, errors };
    }
    return { isValid: false, errors: { general: 'Validation error' } };
  }
}

/**
 * Validates problem report
 * 
 * @param report - Problem report to validate
 * @returns Validation result
 */
export async function validateProblemReport(
  report: { missionId: string; description: string }
): Promise<{ isValid: boolean; errors?: Record<string, string> }> {
  try {
    await problemReportSchema.validate(report, { abortEarly: false });
    return { isValid: true };
  } catch (error) {
    if (error instanceof yup.ValidationError) {
      const errors: Record<string, string> = {};
      error.inner.forEach((err) => {
        if (err.path) {
          errors[err.path] = err.message;
        }
      });
      return { isValid: false, errors };
    }
    return { isValid: false, errors: { general: 'Validation error' } };
  }
}

/**
 * Type for login credentials
 */
export type LoginCredentials = {
  username: string;
  password: string;
};

/**
 * Type for receipt scanner input
 */
export type ReceiptScannerInput = {
  numeroSupport: string;
  total?: number;
};

/**
 * Type for problem report
 */
export type ProblemReportInput = {
  missionId: string;
  description: string;
};
