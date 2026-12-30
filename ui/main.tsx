import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import AppShell from "@/components/AppShell";
import RequireAuth from "@/components/RequireAuth";
import Toaster from "@/components/Toaster";
import BookingDetail from "@/routes/BookingDetail";
import Bookings from "@/routes/Bookings";
import Home from "@/routes/Home";
import Login from "@/routes/Login";
import CheckIn from "@/routes/manage/CheckIn";
import ManageMovies from "@/routes/manage/ManageMovies";
import ManageShows from "@/routes/manage/ManageShows";
import ManageTheatres from "@/routes/manage/ManageTheatres";
import MovieDetail from "@/routes/MovieDetail";
import SeatPicker from "@/routes/SeatPicker";

import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        {/* Open to anyone: you see the view before being asked for an account. */}
        <Route path="/shows/:id" element={<SeatPicker />} />

        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/movies/:id" element={<MovieDetail />} />
          <Route path="/login" element={<Login key="in" />} />
          <Route path="/signup" element={<Login key="up" creating />} />

          <Route element={<RequireAuth />}>
            <Route path="/bookings" element={<Bookings />} />
            <Route path="/bookings/:id" element={<BookingDetail />} />
          </Route>

          <Route element={<RequireAuth roles={["admin", "manager"]} />}>
            <Route path="/manage" element={<ManageShows />} />
            <Route path="/manage/theatres" element={<ManageTheatres />} />
            <Route path="/manage/check-in" element={<CheckIn />} />
          </Route>

          <Route element={<RequireAuth roles={["admin"]} />}>
            <Route path="/manage/movies" element={<ManageMovies />} />
          </Route>
        </Route>

        {/* A static host rewrites every unknown path to index.html (see wrangler.jsonc),
            so unknown routes land here rather than 404ing. */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
    <Toaster />
  </StrictMode>,
);
