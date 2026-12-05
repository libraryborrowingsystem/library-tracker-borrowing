"""Library Borrowing Tracker - simple command-line Python version."""

def main():
    books = []
    while True:
        print("\nLIBRARY BORROWING TRACKER")
        print("1. Add book  2. View/search books  3. Borrow book  4. Return book  5. Remove book  6. Exit")
        choice = input("Choose an option: ").strip()
        if choice == "1":
            title = input("Book title: ").strip()
            author = input("Author: ").strip()
            if not title or not author:
                print("Title and author are required.")
                continue
            books.append({"title": title, "author": author, "borrower": "", "due": ""})
            print("Book added.")
        elif choice == "2":
            term = input("Search title/author, or press Enter for all: ").strip().lower()
            matches = [book for book in books if term in (book["title"] + " " + book["author"] + " " + book["borrower"]).lower()]
            if not matches:
                print("No matching books.")
            for number, book in enumerate(matches, 1):
                status = f"Borrowed by {book['borrower']} (due {book['due']})" if book["borrower"] else "Available"
                print(f"{number}. {book['title']} — {book['author']} | {status}")
        elif choice in ("3", "4", "5"):
            if not books:
                print("There are no books in the library yet.")
                continue
            for number, book in enumerate(books, 1):
                status = "Borrowed" if book["borrower"] else "Available"
                print(f"{number}. {book['title']} — {book['author']} ({status})")
            try:
                index = int(input("Book number: ")) - 1
                book = books[index]
            except (ValueError, IndexError):
                print("That book number is not in the list.")
                continue
            if choice == "3":
                if book["borrower"]:
                    print("This book is already borrowed.")
                    continue
                borrower = input("Borrower's name: ").strip()
                due = input("Due date (YYYY-MM-DD): ").strip()
                if not borrower or not due:
                    print("Borrower and due date are required.")
                    continue
                book["borrower"], book["due"] = borrower, due
                print("Loan recorded.")
            elif choice == "4":
                book["borrower"], book["due"] = "", ""
                print("Book marked as returned.")
            else:
                if book["borrower"]:
                    print("Return this book before removing it.")
                else:
                    books.pop(index)
                    print("Book removed.")
        elif choice == "6":
            print("Goodbye!")
            break
        else:
            print("Choose a number from 1 to 6.")


if __name__ == "__main__":
    main()
