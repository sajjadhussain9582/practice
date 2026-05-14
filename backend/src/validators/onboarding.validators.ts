import { z } from 'zod';

const yearString = z.string().regex(/^\d{4}$/, 'Must be a 4-digit year');

export const uploadOnboardingDocSchema = z.object({
  body: z.object({
    tempSessionId: z.string().min(1),
    name: z.string().min(1),
    type: z.string().min(1),
    size: z.string().optional(),
  }),
});

export const submitOnboardingSchema = z.object({
  body: z.object({
    tempSessionId: z.string().min(1),
    phone: z.string().optional(),
    location: z.string().optional(),
    education: z
      .array(
        z.object({
          degree: z.string().min(1),
          institution: z.string().min(1),
          specialization: z.string().optional(),
          gpa: z.number().min(0).max(4).optional(),
          from: yearString,
          to: yearString,
        }),
      )
      .min(1, 'At least one education record is required'),
    employment: z
      .array(
        z.object({
          organization: z.string().min(1),
          position: z.string().min(1),
          from: yearString,
          to: yearString,
          duration: z.string().optional(),
        }),
      )
      .min(1, 'At least one employment record is required'),
  }),
});
