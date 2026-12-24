import React from 'react';
import { Link } from 'react-router-dom';
import { FiGithub, FiTwitter, FiInstagram, FiMail, FiMapPin, FiPhone } from 'react-icons/fi';

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      className="text-slate-100 border-t border-white/10"
      style={{ background: 'linear-gradient(135deg, #1A1F5E 0%, #2C3DD4 60%, #7B3FF2 100%)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start justify-items-center">

          {/* Logo & Description */}
          <div className="space-y-4 w-full max-w-sm text-left">
            <Link to="/" className="inline-block text-2xl font-extrabold text-white tracking-tight hover:opacity-90 transition-opacity">
              AptiNexus
            </Link>
            <p className="text-sm leading-relaxed text-white/70">
              Prepare smarter with topic-wise aptitude tests, timed assessments, instant explanations,
              and detailed performance analytics. Elevate your cognitive abilities today.
            </p>
            <div className="flex space-x-4">
              <a href="#" className="text-white/60 hover:text-white transition-colors duration-150"><FiInstagram className="w-5 h-5" /></a>
              <a href="#" className="text-white/60 hover:text-white transition-colors duration-150"><FiTwitter className="w-5 h-5" /></a>
              <a href="#" className="text-white/60 hover:text-white transition-colors duration-150"><FiGithub className="w-5 h-5" /></a>
            </div>
          </div>

          {/* Resources */}
          <div className="w-full max-w-xs text-left">
            <h4 className="text-white font-bold text-sm tracking-wider uppercase mb-6">Resources</h4>
            <ul className="space-y-2.5 text-sm text-white/65">
              <li><Link to="/login"    className="hover:text-white transition-colors">Portal Login</Link></li>
              <li><Link to="/register" className="hover:text-white transition-colors">Register Account</Link></li>
              <li><a href="#faq"       className="hover:text-white transition-colors">FAQ</a></li>
              <li><a href="#about"     className="hover:text-white transition-colors">About Us</a></li>
            </ul>
          </div>

          {/* Contact */}
          <div className="w-full max-w-xs text-left">
            <h4 className="text-white font-bold text-sm tracking-wider uppercase mb-6">Get in Touch</h4>
            <ul className="space-y-2.5 text-sm text-white/65">
              <li className="flex items-center space-x-3">
                <FiMail className="w-4 h-4 text-accent shrink-0" />
                <span>info.anviotech@gmail.com</span>
              </li>
              <li className="flex items-center space-x-3">
                <FiPhone className="w-4 h-4 text-accent shrink-0" />
                <span> +91 97888 87321</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="h-px bg-white/10 my-6" />

        <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-white/45">
          <p>&copy; {currentYear} AptiNexus. All rights reserved.</p>
          <div className="flex space-x-6 mt-4 sm:mt-0">
            <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-white transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-white transition-colors">Cookie Settings</a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
