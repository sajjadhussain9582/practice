import type { TemplateId, TemplatePayloadMap } from "../types";

export type RenderedTemplate = {
  subject: string;
  html: string;
  text: string;
};

type TemplateRenderer<T> = (payload: T) => RenderedTemplate;

const registry: { [K in TemplateId]: TemplateRenderer<TemplatePayloadMap[K]> } =
  {
    "employee-credentials": ({
      employeeName,
      email,
      tempPassword,
      loginUrl,
    }) => ({
      subject: "Your TeamOps login credentials",
      html: `
<div style="margin:0;padding:24px;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:22px 24px;background:linear-gradient(135deg,#0f766e,#14b8a6);color:#ffffff;">
        <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">TeamOps</p>
        <h2 style="margin:8px 0 0;font-size:22px;line-height:1.35;font-weight:700;">Welcome, ${employeeName}</h2>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px;">
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
          Your employee account has been created successfully. Use the credentials below to sign in.
        </p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dbeafe;border-radius:10px;background:#f8fafc;overflow:hidden;">
          <tr>
            <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#64748b;font-weight:600;">Email</td>
            <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${email}</td>
          </tr>
          <tr>
            <td style="padding:12px 14px;font-size:12px;color:#64748b;font-weight:600;">Temporary Password</td>
            <td style="padding:12px 14px;font-size:14px;color:#0f172a;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${tempPassword}</td>
          </tr>
        </table>

        <p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#475569;">
          For security, you will be asked to set a new password after your first login.
        </p>

        <div style="margin-top:20px;">
          <a href="${loginUrl}" style="display:inline-block;background:#14b8a6;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 18px;border-radius:8px;">
            Log in to TeamOps
          </a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;">
        <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;">
          This is an automated message. Please do not reply.
        </p>
      </td>
    </tr>
  </table>
</div>
    `.trim(),
      text: [
        `Welcome to TeamOps, ${employeeName}!`,
        "",
        "An account has been created for you.",
        "",
        `Email:              ${email}`,
        `Temporary Password: ${tempPassword}`,
        "",
        `Log in at: ${loginUrl}`,
        "",
        "You will be asked to set a new password on first login.",
      ].join("\n"),
    }),
  };

export function renderTemplate<T extends TemplateId>(
  id: T,
  payload: TemplatePayloadMap[T],
): RenderedTemplate {
  const renderer = registry[id] as TemplateRenderer<TemplatePayloadMap[T]>;
  return renderer(payload);
}
