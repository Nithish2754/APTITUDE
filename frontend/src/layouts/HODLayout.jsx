import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';

const HODLayout = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="pt-20">
        <main className="min-h-[calc(100vh-80px)] p-5 md:p-8">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default HODLayout;
