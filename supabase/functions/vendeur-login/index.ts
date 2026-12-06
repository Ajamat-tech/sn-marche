// POST /vendeur-login {pin} -> {token}
import { makeLogin } from "../_shared/login.ts";
Deno.serve(makeLogin("vendeur"));
