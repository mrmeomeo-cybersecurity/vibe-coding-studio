const DEFAULT_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Preview</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen bg-slate-950 text-white flex items-center justify-center p-8">
  <div class="max-w-lg text-center space-y-4">
    <span class="inline-block px-3 py-1 rounded-full text-xs font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">Ready to Vibe Code</span>
    <h1 class="text-4xl font-bold tracking-tight">Describe your app on the left</h1>
    <p class="text-slate-400 text-sm">Configure your Gemini or OpenAI-compatible API key in <strong>API Settings</strong>, pick a template or write a prompt, and watch your site render live here.</p>
  </div>
</body>
</html>`;

const SYSTEM_PROMPT = `You are an expert frontend engineer and UI designer.
Return ONLY a complete, self-contained single-file HTML document starting with <!DOCTYPE html> and ending with </html>.
- Use Tailwind CSS via <script src="https://cdn.tailwindcss.com"></script>.
- Include clean, responsive modern styling and interactive vanilla JavaScript when helpful.
- Do NOT wrap the output in markdown code fences or add explanations outside the HTML.`;

const els = {
  previewFrame: document.getElementById("previewFrame"),
  codeEditor: document.getElementById("codeEditor"),
  previewPane: document.getElementById("previewPane"),
  codePane: document.getElementById("codePane"),
  btnViewPreview: document.getElementById("btnViewPreview"),
  btnViewCode: document.getElementById("btnViewCode"),
  btnCopyCode: document.getElementById("btnCopyCode"),
  btnDownload: document.getElementById("btnDownload"),
  btnSettings: document.getElementById("btnSettings"),
  btnCloseSettings: document.getElementById("btnCloseSettings"),
  btnSaveSettings: document.getElementById("btnSaveSettings"),
  settingsModal: document.getElementById("settingsModal"),
  cfgProvider: document.getElementById("cfgProvider"),
  cfgBaseUrl: document.getElementById("cfgBaseUrl"),
  cfgModel: document.getElementById("cfgModel"),
  cfgApiKey: document.getElementById("cfgApiKey"),
  baseUrlGroup: document.getElementById("baseUrlGroup"),
  keyStatusDot: document.getElementById("keyStatusDot"),
  providerBadge: document.getElementById("providerBadge"),
  promptForm: document.getElementById("promptForm"),
  promptInput: document.getElementById("promptInput"),
  btnGenerate: document.getElementById("btnGenerate"),
  btnReset: document.getElementById("btnReset"),
  chatLog: document.getElementById("chatLog"),
};

let currentHtml = localStorage.getItem("vcs_html") || DEFAULT_HTML;

function loadSettings() {
  const saved = JSON.parse(localStorage.getItem("vcs_settings") || "{}");
  return {
    provider: saved.provider || "gemini",
    baseUrl: saved.baseUrl || "https://api.openai.com/v1",
    model: saved.model || "gemini-flash-latest",
    apiKey: saved.apiKey || "",
  };
}

function syncSettingsUI() {
  const cfg = loadSettings();
  els.cfgProvider.value = cfg.provider;
  els.cfgBaseUrl.value = cfg.baseUrl;
  els.cfgModel.value = cfg.model;
  els.cfgApiKey.value = cfg.apiKey;
  els.baseUrlGroup.classList.toggle("hidden", cfg.provider === "gemini");
  els.keyStatusDot.className = `w-2 h-2 rounded-full ${cfg.apiKey ? "bg-emerald-400" : "bg-amber-400"}`;
  els.providerBadge.textContent = `Provider: ${cfg.provider === "gemini" ? "Gemini" : "OpenAI-Compat"} (${cfg.model})`;
}

function renderHtml(html) {
  currentHtml = html;
  localStorage.setItem("vcs_html", html);
  els.previewFrame.srcdoc = html;
  els.codeEditor.value = html;
}

function appendMessage(role, text) {
  const div = document.createElement("div");
  div.className = role === "user"
    ? "bg-cyan-500/10 border border-cyan-500/30 rounded-xl p-3 text-slate-100 text-xs"
    : "bg-slate-800/70 border border-slate-700 rounded-xl p-3 text-slate-300 text-xs";
  div.innerHTML = `<span class="font-semibold block mb-1 ${role === "user" ? "text-cyan-300" : "text-emerald-300"}">${role === "user" ? "You" : "Studio"}</span>`;
  const p = document.createElement("p");
  p.textContent = text;
  div.appendChild(p);
  els.chatLog.appendChild(div);
  els.chatLog.scrollTop = els.chatLog.scrollHeight;
}

function stripCodeFences(raw) {
  return raw
    .replace(/^```html\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

async function callAI(userPrompt) {
  const cfg = loadSettings();
  if (!cfg.apiKey) {
    els.settingsModal.classList.remove("hidden");
    throw new Error("Please enter your API key in API Settings first.");
  }

  const fullPrompt = `${SYSTEM_PROMPT}\n\nCurrent HTML (modify or replace based on the user request):\n${currentHtml}\n\nUser request:\n${userPrompt}`;

  if (cfg.provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: fullPrompt }] }],
        generationConfig: { temperature: 0.7 },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `Gemini HTTP ${res.status}`);
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    return stripCodeFences(text);
  }

  const base = cfg.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Current HTML:\n${currentHtml}\n\nRequest:\n${userPrompt}` },
      ],
      temperature: 0.7,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `API HTTP ${res.status}`);
  return stripCodeFences(data.choices?.[0]?.message?.content || "");
}

els.btnViewPreview.addEventListener("click", () => {
  els.previewPane.classList.remove("hidden");
  els.codePane.classList.add("hidden");
  els.btnViewPreview.className = "px-3 py-1.5 rounded-md bg-cyan-500/20 text-cyan-300 font-medium";
  els.btnViewCode.className = "px-3 py-1.5 rounded-md text-slate-400 hover:text-slate-200";
});

els.btnViewCode.addEventListener("click", () => {
  els.codePane.classList.remove("hidden");
  els.previewPane.classList.add("hidden");
  els.btnViewCode.className = "px-3 py-1.5 rounded-md bg-cyan-500/20 text-cyan-300 font-medium";
  els.btnViewPreview.className = "px-3 py-1.5 rounded-md text-slate-400 hover:text-slate-200";
});

els.codeEditor.addEventListener("input", (e) => {
  currentHtml = e.target.value;
  localStorage.setItem("vcs_html", currentHtml);
  els.previewFrame.srcdoc = currentHtml;
});

document.querySelectorAll(".vp-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".vp-btn").forEach((b) => {
      b.className = "vp-btn px-2.5 py-1.5 rounded-md text-slate-400 hover:text-slate-200";
    });
    btn.className = "vp-btn px-2.5 py-1.5 rounded-md bg-slate-700 text-slate-100";
    els.previewFrame.style.width = btn.dataset.vp;
  });
});

document.querySelectorAll(".tpl-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    els.promptInput.value = btn.dataset.prompt;
    els.promptInput.focus();
  });
});

els.btnCopyCode.addEventListener("click", async () => {
  await navigator.clipboard.writeText(currentHtml);
  els.btnCopyCode.textContent = "Copied!";
  setTimeout(() => (els.btnCopyCode.textContent = "Copy HTML"), 1500);
});

els.btnDownload.addEventListener("click", () => {
  const blob = new Blob([currentHtml], { type: "text/html" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "vibe-app.html";
  a.click();
  URL.revokeObjectURL(a.href);
});

els.btnSettings.addEventListener("click", () => {
  syncSettingsUI();
  els.settingsModal.classList.remove("hidden");
});

els.btnCloseSettings.addEventListener("click", () => els.settingsModal.classList.add("hidden"));

els.cfgProvider.addEventListener("change", () => {
  const isGemini = els.cfgProvider.value === "gemini";
  els.baseUrlGroup.classList.toggle("hidden", isGemini);
  if (isGemini && !els.cfgModel.value.startsWith("gemini")) {
    els.cfgModel.value = "gemini-flash-latest";
  } else if (!isGemini && els.cfgModel.value.startsWith("gemini")) {
    els.cfgModel.value = "gpt-4o-mini";
  }
});

els.btnSaveSettings.addEventListener("click", () => {
  localStorage.setItem(
    "vcs_settings",
    JSON.stringify({
      provider: els.cfgProvider.value,
      baseUrl: els.cfgBaseUrl.value.trim(),
      model: els.cfgModel.value.trim() || "gemini-flash-latest",
      apiKey: els.cfgApiKey.value.trim(),
    })
  );
  syncSettingsUI();
  els.settingsModal.classList.add("hidden");
});

els.btnReset.addEventListener("click", () => {
  renderHtml(DEFAULT_HTML);
  appendMessage("assistant", "Reset preview to starter template.");
});

els.promptForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const prompt = els.promptInput.value.trim();
  if (!prompt) return;

  appendMessage("user", prompt);
  els.promptInput.value = "";
  els.btnGenerate.disabled = true;
  els.btnGenerate.textContent = "Building...";

  try {
    const html = await callAI(prompt);
    if (!html.includes("<html") && !html.includes("<!DOCTYPE")) {
      throw new Error("Model did not return a valid HTML document.");
    }
    renderHtml(html);
    appendMessage("assistant", "Generated and updated live preview!");
  } catch (err) {
    appendMessage("assistant", `Error: ${err.message}`);
  } finally {
    els.btnGenerate.disabled = false;
    els.btnGenerate.textContent = "Generate";
  }
});

syncSettingsUI();
renderHtml(currentHtml);
