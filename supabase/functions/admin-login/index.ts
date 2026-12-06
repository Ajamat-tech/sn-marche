// POST /admin-login {pin} -> {token}
import { makeLogin } from "../_shared/login.ts";
Deno.serve(makeLogin("admin"));
