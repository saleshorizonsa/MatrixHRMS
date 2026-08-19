import React, { useState, useEffect, useCallback, useRef, createContext, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "@/components/TranslationContext";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction
} from "@/components/ui/alert-dialog";

const NavigationGuardContext = createContext(null);

export function useNavigationGuard() {
  return useContext(NavigationGuardContext);
}

export default function NavigationGuardProvider({ children }) {
  const { language } = useTranslation();
  const isRTL = language === "ar";
  const navigate = useNavigate();
  const location = useLocation();
  const [isDirty, setIsDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState(null); // callback to run on confirm
  const dirtyRef = useRef(false);
  useEffect(() => { dirtyRef.current = isDirty; }, [isDirty]);

  // Mark dirty whenever a field inside a <form> changes; clear on submit (save)
  useEffect(() => {
    const handleFieldChange = (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;
      if (target.closest("form")) setIsDirty(true);
    };
    document.addEventListener("input", handleFieldChange, true);
    document.addEventListener("change", handleFieldChange, true);
    return () => {
      document.removeEventListener("input", handleFieldChange, true);
      document.removeEventListener("change", handleFieldChange, true);
    };
  }, []);

  // Clear the dirty flag whenever a navigation actually completes
  useEffect(() => {
    setIsDirty(false);
  }, [location.pathname]);

  // Warn on browser close / refresh / external navigation
  useEffect(() => {
    const handler = (e) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  // Intercept internal <Link> clicks when there are unsaved changes
  useEffect(() => {
    const handleClick = (e) => {
      if (!dirtyRef.current) return;
      const anchor = e.target?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.getAttribute("target") === "_blank") return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const pathOnly = href.split("?")[0].split("#")[0];
      if (pathOnly === location.pathname) return;
      e.preventDefault();
      setPendingLeave(() => () => navigate(href));
    };
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [location.pathname]);

  // Public: call before any leave action (modal close, cancel, route nav).
  // Runs immediately if clean, otherwise prompts first.
  const confirmLeave = useCallback((onLeave) => {
    if (!dirtyRef.current) { onLeave?.(); return; }
    setPendingLeave(() => onLeave);
  }, []);

  const handleLeave = () => {
    const cb = pendingLeave;
    setIsDirty(false);
    setPendingLeave(null);
    if (cb) cb();
  };

  const handleStay = () => setPendingLeave(null);

  const markClean = useCallback(() => setIsDirty(false), []);
  const markDirty = useCallback(() => setIsDirty(true), []);

  return (
    <NavigationGuardContext.Provider value={{ markClean, markDirty, isDirty, confirmLeave }}>
      {children}
      <AlertDialog open={!!pendingLeave} onOpenChange={(open) => { if (!open) handleStay(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isRTL ? "تغييرات غير محفوظة" : "Unsaved Changes"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isRTL
                ? "لديك تغييرات غير محفوظة. هل تريد البقاء أم المغادرة وتجاهل التغييرات؟"
                : "You have unsaved changes. Do you want to stay, or leave and discard them?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className={isRTL ? "flex-row-reverse sm:flex-row-reverse" : ""}>
            <AlertDialogCancel onClick={handleStay}>
              {isRTL ? "البقاء" : "Stay"}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLeave}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isRTL ? "مغادرة وتجاهل" : "Leave & Discard"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </NavigationGuardContext.Provider>
  );
}