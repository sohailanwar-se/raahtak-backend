import nodemailer from "nodemailer";

// Logo URL for emails (Cloudinary)
const logoUrl = "https://res.cloudinary.com/dtxvptsiz/image/upload/v1754631234/logo_epgdxf.png";

// Common wrapper for all emails
const emailWrapper = (content) => `
  <div style="background: #FCF8F3; font-family: 'Segoe UI', 'Inter', Arial, sans-serif; max-width: 600px; margin: auto; padding: 40px 0;">
    <div style="background: #fff; border-radius: 18px; box-shadow: 0 4px 24px rgba(156,139,110,0.10); max-width: 420px; margin: auto; padding: 36px 32px 32px 32px;">
      <div style="text-align: center;">
        <img src="${logoUrl}" alt="Raahtak Logo" style="height: 110px; margin-bottom: 18px;" />
      </div>
      ${content}
      <hr style="margin: 32px 0 18px 0; border: none; border-top: 1px solid #EFE8DD;">
      <p style="font-size: 0.85rem; color: #C2B7A3; text-align: center;">
        This is an automated message – please do not reply.
      </p>
    </div>
  </div>
`;

/**
 * Send OTP email
 */
export const send_otp_email = async (to_email, user_name, otp) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    const html = emailWrapper(`
      <h1 style="color: #9C8B6E; font-size: 2.2rem; font-weight: 700; margin: 0 0 10px 0; letter-spacing: 1px;">🔑 Raahtak Verification</h1>
      <p style="color: #7B6B4D; font-size: 1.1rem; margin: 0 0 18px 0;">Hello <strong>${user_name}</strong>,</p>
      <p style="font-size: 1.05rem; color: #6B5B3E; margin-bottom: 18px;">
        Thank you for joining <span style="color: #9C8B6E; font-weight: 600;">Raahtak</span>! Your One-Time Password (OTP) is:
      </p>
      <div style="background: #FCF8F3; border-radius: 10px; border: 1.5px solid #E7DFD2; padding: 22px 0; margin: 18px 0 22px 0; text-align: center;">
        <span style="font-size: 2.3rem; letter-spacing: 10px; color: #9C8B6E; font-weight: 700;">${otp}</span>
      </div>
      <p style="font-size: 1rem; color: #7B6B4D; margin-bottom: 24px;">
        This OTP is valid for 2 minutes. Please do not share it with anyone.
      </p>
      <p style="color: #B3A58C; font-size: 0.95rem; text-align: center; margin-top: 24px;">Best regards,<br><strong>Raahtak Team</strong></p>
    `);

    const mail_options = {
        from: `"Raahtak" <${process.env.SMTP_USER}>`,
        to: to_email,
        subject: "🔑 Your OTP for Raahtak Account Verification",
        html,
    };

    await transporter.sendMail(mail_options);
};

/**
 * Send host approval notification
 */
export const send_host_approval_email = async (to_email, user_name) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    const html = emailWrapper(`
      <h1 style="color: #9C8B6E; font-size: 2rem; font-weight: 700; margin: 0 0 10px 0;">🎉 Host Account Approved</h1>
      <p style="color: #7B6B4D; font-size: 1.1rem; margin: 0 0 18px 0;">Congratulations <strong>${user_name}</strong>!</p>
      <p style="font-size: 1.05rem; color: #6B5B3E; margin-bottom: 18px;">
        Your host account has been verified and approved by our team. You can now:
      </p>
      <ul style="font-size: 1rem; color: #6B5B3E; padding-left: 20px;">
        <li>List your properties for rent</li>
        <li>Receive booking requests</li>
        <li>Access your host dashboard</li>
      </ul>
      <div style="text-align: center; margin: 25px 0;">
        <a href="${process.env.FRONTEND_URL}/host/listing" 
           style="background: #9C8B6E; color: white; padding: 12px 24px; 
                  text-decoration: none; border-radius: 8px; font-weight: bold;">
          Go to Host Dashboard
        </a>
      </div>
      <p style="color: #B3A58C; font-size: 0.95rem; text-align: center; margin-top: 24px;">Best regards,<br><strong>Raahtak Team</strong></p>
    `);

    const mail_options = {
        from: `"Raahtak" <${process.env.SMTP_USER}>`,
        to: to_email,
        subject: "🎉 Your Host Account Has Been Approved!",
        html,
    };

    await transporter.sendMail(mail_options);
};

/**
 * Send host rejection notification
 */
export const send_host_rejection_email = async (
    to_email,
    user_name,
    reason
) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    const html = emailWrapper(`
      <h1 style="color: #C94B4B; font-size: 2rem; font-weight: 700; margin: 0 0 10px 0;">⚠️ Verification Required</h1>
      <p style="color: #7B6B4D; font-size: 1.1rem; margin: 0 0 18px 0;">Hello <strong>${user_name}</strong>,</p>
      <p style="font-size: 1.05rem; color: #6B5B3E; margin-bottom: 18px;">
        We need additional verification for your host account:
      </p>
      <div style="background: #FFF3F3; border-radius: 10px; border: 1.5px solid #E7DFD2; padding: 18px 0; margin: 18px 0 22px 0; text-align: center;">
        <span style="font-size: 1.1rem; color: #C94B4B;"><strong>Reason:</strong> ${reason}</span>
      </div>
      <p style="font-size: 1rem; color: #7B6B4D; margin-bottom: 24px;">
        Please update your documents and resubmit for verification.
      </p>
      <div style="text-align: center; margin: 25px 0;">
        <a href="${process.env.FRONTEND_URL}/host/listing" 
           style="background: #9C8B6E; color: white; padding: 12px 24px; 
                  text-decoration: none; border-radius: 8px; font-weight: bold;">
          Complete Verification
        </a>
      </div>
      <p style="color: #B3A58C; font-size: 0.95rem; text-align: center; margin-top: 24px;">Best regards,<br><strong>Raahtak Team</strong></p>
    `);

    const mail_options = {
        from: `"Raahtak" <${process.env.SMTP_USER}>`,
        to: to_email,
        subject: "⚠️ Host Account Verification Update",
        html,
    };

    await transporter.sendMail(mail_options);
};

/**
 * Send invitation notification to local partner
 */
export const send_local_partner_invitation_email = async (
    to_email,
    local_partner_name,
    host_name,
    message
) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    const html = emailWrapper(`
      <h1 style="color: #9C8B6E; font-size: 2rem; font-weight: 700; margin: 0 0 10px 0;">Raahtak Partnership Invitation</h1>
      <p style="color: #7B6B4D; font-size: 1.1rem; margin: 0 0 18px 0;">Hello <strong>${local_partner_name}</strong>,</p>
      <p style="font-size: 1.05rem; color: #6B5B3E; margin-bottom: 18px;">
        <strong>${host_name}</strong> has invited you to collaborate as a <b>Local Partner</b> on <b>Raahtak</b>.
      </p>
      <div style="background: #FCF8F3; border-radius: 10px; border: 1.5px solid #E7DFD2; padding: 18px 0; margin: 18px 0 22px 0; text-align: center;">
        <span style="font-size: 1.1rem; color: #9C8B6E;"><strong>Message from Host:</strong> ${message ? message : "No message provided."}</span>
      </div>
      <p style="font-size: 1rem; color: #7B6B4D; margin-bottom: 24px;">
        Please log in to your Raahtak account to view and respond to this invitation.
      </p>
      <div style="text-align: center; margin: 25px 0;">
        <a href="${process.env.LOCAL_PARTNER_DASHBOARD_URL || '#'}" 
           style="background: #9C8B6E; color: white; padding: 12px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 1.1rem;">
          Go to Raahtak
        </a>
      </div>
      <p style="color: #B3A58C; font-size: 0.95rem; text-align: center; margin-top: 24px;">Best regards,<br><strong>Raahtak Team</strong></p>
    `);

    const mail_options = {
        from: `"Raahtak" <${process.env.SMTP_USER}>`,
        to: to_email,
        subject: "You've been invited to collaborate as a Local Partner!",
        html,
    };

    await transporter.sendMail(mail_options);
};

/**
 * Notify host when local partner accepts their invitation to a local partner
 */
export const send_host_invitation_approved_email = async (
    to_email,
    host_name,
    local_partner_name
) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    const html = emailWrapper(`
      <h1 style="color: #9C8B6E; font-size: 2rem; font-weight: 700; margin: 0 0 10px 0;">✅ Invitation Accepted</h1>
      <p style="color: #7B6B4D; font-size: 1.1rem; margin: 0 0 18px 0;">Hello <strong>${host_name}</strong>,</p>
      <p style="font-size: 1.05rem; color: #6B5B3E; margin-bottom: 18px;">
        Your invitation for <strong>${local_partner_name}</strong> to join as a Local Partner has been <b>Accepted</b>.
      </p>
      <p style="font-size: 1rem; color: #7B6B4D; margin-bottom: 24px;">You can now collaborate with your local partner on Raahtak.</p>
      <div style="text-align: center; margin: 25px 0;">
        <a href="${process.env.FRONTEND_URL}/host/listing" style="background: #9C8B6E; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Go to Dashboard</a>
      </div>
      <p style="color: #B3A58C; font-size: 0.95rem; text-align: center; margin-top: 24px;">Best regards,<br><strong>Raahtak Team</strong></p>
    `);

    const mail_options = {
        from: `"Raahtak" <${process.env.SMTP_USER}>`,
        to: to_email,
        subject: "✅ Your Local Partner Invitation Was Accepted!",
        html,
    };
    await transporter.sendMail(mail_options);
};

/**
 * Notify host when local partner rejects their invitation to a local partner
 */
export const send_host_invitation_rejected_email = async (
    to_email,
    host_name,
    local_partner_name,
    reason
) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    const html = emailWrapper(`
      <h1 style="color: #C94B4B; font-size: 2rem; font-weight: 700; margin: 0 0 10px 0;">❌ Invitation Rejected</h1>
      <p style="color: #7B6B4D; font-size: 1.1rem; margin: 0 0 18px 0;">Hello <strong>${host_name}</strong>,</p>
      <p style="font-size: 1.05rem; color: #6B5B3E; margin-bottom: 18px;">
        Your invitation for <strong>${local_partner_name}</strong> to join as a Local Partner has been <b>rejected</b>.
      </p>
      <div style="background: #FFF3F3; border-radius: 10px; border: 1.5px solid #E7DFD2; padding: 18px 0; margin: 18px 0 22px 0; text-align: center;">
        <span style="font-size: 1.1rem; color: #C94B4B;"><strong>Reason:</strong> ${reason ? reason : 'No reason provided.'}</span>
      </div>
      <p style="font-size: 1rem; color: #7B6B4D; margin-bottom: 24px;">You may contact support or try inviting another local partner.</p>
      <div style="text-align: center; margin: 25px 0;">
        <a href="${process.env.FRONTEND_URL}/host/listing" style="background: #C94B4B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Go to Dashboard</a>
      </div>
      <p style="color: #B3A58C; font-size: 0.95rem; text-align: center; margin-top: 24px;">Best regards,<br><strong>Raahtak Team</strong></p>
    `);

    const mail_options = {
        from: `"Raahtak" <${process.env.SMTP_USER}>`,
        to: to_email,
        subject: "❌ Your Local Partner Invitation Was Rejected!",
        html,
    };
    await transporter.sendMail(mail_options);
};

/**
 * Send email verification mail
 */
export const send_verification_email = async (to_email, user_name, verification_link) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    const html = emailWrapper(`
      <h1 style="color: #9C8B6E; font-size: 2rem; font-weight: 700; text-align: center; margin-bottom: 12px;">Email Verification</h1>
      <p style="color: #7B6B4D; font-size: 1.1rem; margin: 0 0 18px 0;">Hello <strong>${user_name}</strong>,</p>
      <p style="font-size: 1.05rem; color: #6B5B3E; margin-bottom: 18px;">
        Please verify your email address by clicking the button below:
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${verification_link}" style="background: #9C8B6E; color: #fff; padding: 15px 30px; border-radius: 8px; text-decoration: none; font-size: 18px;">Verify Email</a>
      </div>
      <p style="font-size: 1rem; color: #7B6B4D; margin-bottom: 24px;">If you did not create a Raahtak account, you can ignore this email.</p>
      <p style="color: #B3A58C; font-size: 0.95rem; text-align: center; margin-top: 24px;">Best regards,<br><strong>Raahtak Team</strong></p>
    `);

    const mail_options = {
        from: `"Raahtak" <${process.env.SMTP_USER}>`,
        to: to_email,
        subject: "Verify your Raahtak Account Email",
        html,
    };

    await transporter.sendMail(mail_options);
};

export default {
    send_otp_email,
    send_host_approval_email,
    send_host_rejection_email,
    send_local_partner_invitation_email,
    send_host_invitation_approved_email,
    send_host_invitation_rejected_email,
    send_verification_email
};