import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Printed on every generated Excel and PDF, as on the company's PR template; the client keeps its own copy in utils/company.js
export const COMPANY = {
  name: 'Singh Saab Power Services Pvt. Ltd.',
  legalName: 'SINGHSAAB POWER SERVICES PRIVATE LIMITED', // as written on the PR template
  gst: '03ABOCS5252N1ZV',
  phone: '+91 8853875568 | +91 9957611472',
  email: 'info@singhsaab.in',
  website: 'www.singhsaab.in',
  address: 'Patiala Road, Bhadson, Patiala, Punjab - 147202, India',
  logoPath: path.resolve(__dirname, '../../../client/public/logo.png'),
  // PDFs use the black-background logo from the client's PR template (tester report #14)
  pdfLogoPath: path.resolve(__dirname, '../templates/logo-dark.png'),
  prTemplatePath: path.resolve(__dirname, '../templates/purchase-requisition.xlsx'),
};

export const COMPANY_CONTACT = `GST No.: ${COMPANY.gst}  |  ${COMPANY.phone}  |  ${COMPANY.email}  |  ${COMPANY.website}`;
