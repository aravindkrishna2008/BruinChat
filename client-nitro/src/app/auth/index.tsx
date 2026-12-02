import { useEffect } from "react";
import { useRouter } from "../../navigation/router";

export default function AuthIndex() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/auth/welcome/welcome");
  }, [router]);

  return null;
}
