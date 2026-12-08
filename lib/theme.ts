export const themeStorageKey = "tinkerflow-theme";

export type ThemeChoice = "system" | "light" | "dark";

export const themeScript = `(function(){try{var c=localStorage.getItem("${themeStorageKey}");var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;
