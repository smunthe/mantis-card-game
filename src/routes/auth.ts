import { Router } from "express";
import Users from "../db/users.js";
import bcrypt from "bcrypt";

const router = Router();

router.post("/register", async (request, response) => {
  const { email, password } = request.body as {
    email?: string;
    password?: string;
  };

  // Validate that both fields were submitted.
  if (!email || !password) {
    response.render("auth/register", {
      title: "Register",
      error: "Email and password are required",
    });
    return;
  }

  try {
    const userExists = await Users.existing(email);
    if (userExists) {
      response.render("auth/register", {
        title: "Register",
        error: "Email already in use",
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const dbUser = await Users.create(email, passwordHash);

    // Save the user info to the session so the lobby can display it.
    request.session.user = {
      id: dbUser.id,
      email: dbUser.email,
      created_at: dbUser.created_at,
    };

    // Registration successful — send them to the lobby.
    response.redirect("/lobby");
  } catch (error) {
    console.error("register error:", error);
    response.render("auth/register", {
      title: "Register",
      error: "Registration failed, please try again",
    });
  }
});

router.post("/login", async (request, response) => {
  const { email, password } = request.body as {
    email?: string;
    password?: string;
  };

  // Validate that both fields were submitted.
  if (!email || !password) {
    response.render("auth/login", {
      title: "Login",
      error: "Email and password are required",
    });
    return;
  }

  try {
    const dbUser = await Users.findByEmail(email);
    const isMatch = await bcrypt.compare(password, dbUser.password_hash);
    if (!isMatch) {
      throw new Error("Invalid email or password");
    }

    // Save the user info to the session so the lobby can display it.
    request.session.user = {
      id: dbUser.id,
      email: dbUser.email,
      created_at: dbUser.created_at,
    };

    // Login successful — send them to the lobby.
    response.redirect("/lobby");
  } catch (error) {
    console.error("login error:", error);
    response.render("auth/login", {
      title: "Login",
      error: "Invalid email or password",
    });
  }
});

router.post("/logout", (request, response) => {
  request.session.destroy((error) => {
    if (error) {
      console.error("logout error:", error);
      response.redirect("/lobby");
      return;
    }

    // Session destroyed — clear the cookie and send them back to login.
    response.clearCookie("connect.sid");
    response.redirect("/login");
  });
});

export default router;
