// free signals: https://194-242-56-10.sslip.io/m/gh
// The startup the user entered and its assessment live in sessionStorage, so every view can use them.
const read = (key) => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };

export const store = {
  getInput: () => read("deadpool.input"),
  getAssessment: () => read("deadpool.assessment"),
  getBrief: () => read("deadpool.brief"),
  setInput(input) { write("deadpool.input", input); sessionStorage.removeItem("deadpool.brief"); },
  setAssessment: (a) => write("deadpool.assessment", a),
  setBrief: (b) => write("deadpool.brief", b),
};
