import React from 'react';
import { Link } from 'react-router-dom';
import { FiMail, FiPhone } from 'react-icons/fi';

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-background border-t border-slate-200 text-slate-600">
      <div className="container py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 items-start">
          <div className="space-y-3 text-left max-w-sm">
            <Link to="/" className="inline-flex items-center space-x-2">
              <img src="/logo.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
              <span className="text-base font-semibold text-slate-900 font-manrope">AptiNexus</span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-500">
              Departmental aptitude examination and practice portal with timed proctoring, curated question banks, and verified scorecards.
            </p>
          </div>

          <div className="text-left">
            <p className="text-slate-900 font-semibold text-sm mb-4">Navigation</p>
            <ul className="space-y-2 text-sm text-slate-600">
              <li><Link to="/login" className="hover:text-slate-900 transition-colors">Portal sign in</Link></li>
              <li><Link to="/register" className="hover:text-slate-900 transition-colors">Create account</Link></li>
              <li><a href="/#domains" className="hover:text-slate-900 transition-colors">Aptitude domains</a></li>
              <li><a href="/#faq" className="hover:text-slate-900 transition-colors">Common questions</a></li>
            </ul>
          </div>

          <div className="text-left">
            <p className="text-slate-900 font-semibold text-sm mb-4">Department support</p>
            <ul className="space-y-2.5 text-sm text-slate-600">
              <li className="flex items-center space-x-2.5">
                <FiMail aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
                <span>info.anviotech@gmail.com</span>
              </li>
              <li className="flex items-center space-x-2.5">
                <FiPhone aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
                <span className="num">+91 97888 87321</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="rule-row mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
          <p>{currentYear} AptiNexus Portal</p>
          <p className="mt-2 sm:mt-0">Sri Sairam Engineering College</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
