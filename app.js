const form = document.querySelector("#book-form");
const titleInput = document.querySelector("#book-title");
const authorInput = document.querySelector("#book-author");
const searchInput = document.querySelector("#search-input");
const bookList = document.querySelector("#book-list");
const totalCount = document.querySelector("#total-count");
const availableCount = document.querySelector("#available-count");
const borrowedCount = document.querySelector("#borrowed-count");
const resultCount = document.querySelector("#result-count");
const dialog = document.querySelector("#borrow-dialog");
const borrowForm = document.querySelector("#borrow-form");
const borrowBookId = document.querySelector("#borrow-book-id");
const borrowBookTitle = document.querySelector("#borrow-book-title");
const borrowerName = document.querySelector("#borrower-name");
const dueDateInput = document.querySelector("#due-date");
const installButton = document.querySelector("#install-button");
const cancelEditButton = document.querySelector("#cancel-edit");
const bookSubmitButton = document.querySelector("#book-submit");

const STORAGE_KEY = "library-borrowing-tracker-v1";
const DB_NAME = "library-borrowing-tracker-db";
const DB_VERSION = 1;
let activeFilter = "all";
let installPrompt = null;
let editingBookId = null;
let recentlyRemoved = null;
let books = loadBooks();

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB is unavailable"));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("books")) db.createObjectStore("books", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function initializeDatabase() {
  try {
    const db = await openDatabase();
    const tx = db.transaction(["books", "meta"], "readwrite");
    const store = tx.objectStore("books");
    const meta = tx.objectStore("meta");
    const ready = await new Promise((resolve, reject) => {
      const req = meta.get("initialized"); req.onsuccess = () => resolve(req.result === true); req.onerror = () => reject(req.error);
    });
    if (!ready) {
      const legacy = loadBooks();
      legacy.forEach((book) => store.put(normalizeBook(book)));
      meta.put(true, "initialized");
    }
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
    const readTx = db.transaction("books", "readonly");
    books = await new Promise((resolve, reject) => { const req = readTx.objectStore("books").getAll(); req.onsuccess = () => resolve(req.result.map(normalizeBook)); req.onerror = () => reject(req.error); });
    db.close();
  } catch (error) {
    console.warn("Using browser storage fallback:", error);
  }
  render();
}

function normalizeBook(book) {
  return { ...book, loanHistory: Array.isArray(book.loanHistory) ? book.loanHistory : [] };
}

function loadBooks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveBooks() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(books)); } catch (error) { console.warn("Legacy browser backup could not be updated:", error); }
  openDatabase().then((db) => {
    const tx = db.transaction("books", "readwrite");
    const store = tx.objectStore("books"); store.clear();
    books.forEach((book) => store.put(normalizeBook(book)));
    tx.oncomplete = () => db.close(); tx.onerror = () => { console.error("Could not save library database:", tx.error); db.close(); };
  }).catch((error) => console.error("Could not open library database:", error));
}

function localDate(value = new Date()) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${value}T12:00:00`));
}

function render() {
  const term = searchInput.value.trim().toLocaleLowerCase();
  const filtered = books.filter((book) => {
    const matchesText = `${book.title} ${book.author} ${book.borrower || ""}`.toLocaleLowerCase().includes(term);
    const matchesFilter = activeFilter === "all" || book.status === activeFilter;
    return matchesText && matchesFilter;
  });

  totalCount.textContent = String(books.length);
  availableCount.textContent = String(books.filter((book) => book.status === "available").length);
  borrowedCount.textContent = String(books.filter((book) => book.status === "borrowed").length);
  resultCount.textContent = `${filtered.length} ${filtered.length === 1 ? "book" : "books"}`;
  bookList.replaceChildren();

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const message = document.createElement("div");
    const icon = document.createElement("span");
    icon.textContent = term || activeFilter !== "all" ? "⌕" : "▤";
    const text = document.createElement("span");
    text.textContent = term || activeFilter !== "all" ? "No books match this search or filter." : "Your library is empty. Add the first book to get started.";
    message.append(icon, text);
    empty.append(message);
    bookList.append(empty);
    return;
  }

  for (const book of filtered) {
    const row = document.createElement("article");
    row.className = "book-row";
    const thumb = document.createElement("span");
    thumb.className = "book-thumb";
    thumb.textContent = "▤";

    const info = document.createElement("div");
    info.className = "book-info";
    const title = document.createElement("div");
    title.className = "book-title";
    title.textContent = book.title;
    const author = document.createElement("div");
    author.className = "book-author";
    author.textContent = `by ${book.author}`;
    info.append(title, author);

    const badge = document.createElement("span");
    badge.className = `status-badge${book.status === "borrowed" ? " borrowed" : ""}`;
    badge.textContent = book.status === "borrowed" ? "Borrowed" : "Available";
    if (book.status === "borrowed" && book.borrower) {
      const loan = document.createElement("div");
      const overdue = Boolean(book.dueDate && book.dueDate < localDate());
      loan.className = `book-meta${overdue ? " overdue" : ""}`;
      loan.textContent = `With ${book.borrower}${book.dueDate ? ` · ${overdue ? "OVERDUE · " : "Due "}${formatDate(book.dueDate)}` : ""}`;
      info.append(loan);
    }

    if (book.loanHistory?.length) {
      const history = document.createElement("details"); history.className = "loan-history";
      const summary = document.createElement("summary"); summary.textContent = `Loan history (${book.loanHistory.length})`;
      const list = document.createElement("ul");
      [...book.loanHistory].reverse().forEach((entry) => {
        const line = document.createElement("li");
        line.textContent = `${entry.borrower} · Borrowed ${formatDate(entry.borrowedAt)} · ${entry.returnedAt ? `Returned ${formatDate(entry.returnedAt)}` : `Due ${formatDate(entry.dueDate)}`}`;
        list.append(line);
      });
      history.append(summary, list); info.append(history);
    }

    const action = document.createElement("button");
    action.type = "button";
    action.className = `book-action${book.status === "borrowed" ? " return" : ""}`;
    action.textContent = book.status === "borrowed" ? "Return & clear borrower" : "Borrow";
    if (book.status === "borrowed") action.setAttribute("aria-label", `Return ${book.title} and clear current borrower ${book.borrower || ""}`);
    action.addEventListener("click", () => book.status === "borrowed" ? returnBook(book.id) : openBorrowDialog(book));

    row.append(thumb, info, badge, action);
    const edit = document.createElement("button"); edit.type = "button"; edit.className = "book-edit"; edit.textContent = "Edit";
    edit.setAttribute("aria-label", `Edit ${book.title}`); edit.addEventListener("click", () => editBook(book)); row.append(edit);
    if (book.status === "available") {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "book-remove";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove ${book.title}`);
      remove.addEventListener("click", () => removeBook(book.id));
      row.append(remove);
    }
    bookList.append(row);
  }
}

function openBorrowDialog(book) {
  borrowBookId.value = book.id;
  borrowBookTitle.textContent = book.title;
  borrowerName.value = "";
  const due = new Date();
  due.setDate(due.getDate() + 14);
  dueDateInput.value = localDate(due);
  dialog.showModal();
  borrowerName.focus();
}

function returnBook(id) {
  books = books.map((book) => {
    if (book.id !== id) return book;
    const loanHistory = [...(book.loanHistory || [])];
    if (loanHistory.length && !loanHistory[loanHistory.length - 1].returnedAt) loanHistory[loanHistory.length - 1] = { ...loanHistory[loanHistory.length - 1], returnedAt: localDate() };
    return { ...book, status: "available", borrower: "", dueDate: "", loanHistory };
  });
  saveBooks();
  render();
}

function removeBook(id) {
  const index = books.findIndex((book) => book.id === id);
  if (index < 0) return;
  recentlyRemoved = { book: books[index], index };
  books = books.filter((book) => book.id !== id);
  saveBooks();
  render();
  const notice = document.createElement("div"); notice.className = "undo-notice"; notice.textContent = "Book removed. ";
  const undo = document.createElement("button"); undo.type = "button"; undo.textContent = "Undo";
  undo.addEventListener("click", () => { if (!recentlyRemoved) return; books.splice(recentlyRemoved.index, 0, recentlyRemoved.book); recentlyRemoved = null; saveBooks(); notice.remove(); render(); });
  notice.append(undo); bookList.prepend(notice); setTimeout(() => { recentlyRemoved = null; notice.remove(); }, 7000);
}

function editBook(book) {
  editingBookId = book.id; titleInput.value = book.title; authorInput.value = book.author;
  bookSubmitButton.textContent = "Save changes"; cancelEditButton.hidden = false; titleInput.focus();
  document.querySelector(".add-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function cancelEdit() {
  editingBookId = null; form.reset(); bookSubmitButton.textContent = "＋ Add book"; cancelEditButton.hidden = true;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  const author = authorInput.value.trim();
  if (!title || !author) return;
  if (editingBookId) {
    books = books.map((book) => book.id === editingBookId ? { ...book, title, author } : book);
    cancelEdit();
  } else books.unshift({ id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, title, author, status: "available", borrower: "", dueDate: "", loanHistory: [] });
  saveBooks();
  form.reset();
  titleInput.focus();
  render();
});

borrowForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = borrowBookId.value;
  const name = borrowerName.value.trim();
  if (!name || !dueDateInput.value) return;
  books = books.map((book) => book.id === id ? { ...book, status: "borrowed", borrower: name, dueDate: dueDateInput.value, loanHistory: [...(book.loanHistory || []), { borrower: name, borrowedAt: localDate(), dueDate: dueDateInput.value, returnedAt: "" }] } : book);
  saveBooks();
  dialog.close();
  render();
});

document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
cancelEditButton.addEventListener("click", cancelEdit);
searchInput.addEventListener("input", render);
document.querySelectorAll(".filter").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter").forEach((filterButton) => filterButton.classList.toggle("active", filterButton === button));
    render();
  });
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});
installButton.addEventListener("click", async () => {
  if (!installPrompt) {
    alert("To install, use your browser menu and choose Install app or Add to Home Screen.");
    return;
  }
  await installPrompt.prompt();
  installPrompt = null;
});
window.addEventListener("appinstalled", () => {
  installButton.textContent = "App installed";
  installButton.disabled = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => console.error("Offline support could not start:", error));
  });
}

render();
initializeDatabase();
