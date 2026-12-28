import { waitUntil } from '@vercel/functions'
import nodemailer from 'nodemailer'
import { renderPdf } from './certificate/render.js'

export function createMailer(config) {
  const transport = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null

  async function send(message, devNote) {
    try {
      if (transport) await transport.sendMail({ from: config.mailFrom, ...message })
      else if (!config.production) console.log(`[mail] SMTP_URL not set. To ${message.to}: ${devNote}`)
    } catch (error) {
      console.error(`[mail] "${message.subject}" was not delivered:`, error.message)
    }
  }

  // Sent after the response, without delaying it. On Vercel, waitUntil keeps the function alive until it's done.
  const background = promise => { waitUntil(promise) }

  return {
    available: Boolean(transport) || !config.production,

    sendNotice: (user, subject, text) => background(send({
      to: user.email, subject, text: `Hello ${user.name},\n\n${text}`,
    }, subject)),

    sendReset: (user, link) => background(send({
      to: user.email,
      subject: 'Reset your TagMi password',
      text: `Hello ${user.name},\n\nUse this link within one hour to choose a new password:\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    }, link)),

    sendCertificate: (user, certificate) => background((async () => {
      let attachments = []
      if (transport) {
        try {
          attachments = [{ filename: `tagmi-certificate-${certificate.number}.pdf`, content: await renderPdf(certificate) }]
        } catch (error) {
          console.error('[mail] certificate could not be attached:', error.message)
        }
      }
      await send({
        to: user.email,
        subject: `Your TagMi share certificate No. ${certificate.number}`,
        text: `Hello ${user.name},\n\nYour payment is confirmed and certificate No. ${certificate.number} for ${certificate.units.toLocaleString('en-US')} ordinary shares has been issued.\n\nYou can view and download it at any time: ${config.appUrl}/dashboard`,
        attachments,
      }, `certificate ${certificate.number} issued`)
    })()),
  }
}
