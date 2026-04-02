# Adamas Auto Feedback Submitter

Automate the feedback submission process for Adamas Knowledge City dashboard! This CLI script will seamlessly run through and submit pending feedback tasks automatically.

## Requirements
* Node.js (v18+)

## Installation
1. Clone this repository or download the source code
2. Run installation inside the directory:
   ```bash
   npm install
   ```
3. To install it as a system-wide command, link it globally:
   ```bash
   npm link
   ```

## Usage
There are three simple ways to use the tool based on what you find most convenient!

### Option 1: Interactive Prompts (Recommended)
Simply run the script. It will interactively and safely prompt you for your registration number. It hides your password as you type!

```bash
adamas-feedback
```

### Option 2: Inline Arguments
You can instantly run the script by passing your Registration No and Password right after the command:
```bash
adamas-feedback "AU/2023/1234567" "YourPassword"
```

### Option 3: Dotenv File
If you run it frequently, you can create a file named `.env` locally in the directory without having to memorize or enter your credentials over and over:
```properties
REGISTRATION_NO="AU/2023/1234567"
PASSWORD="YourPassword"
```
Then, just run:
```bash
adamas-feedback
```

### Note
If you didn't do `npm link`, you can run the script normally by doing `node auto_feedback.js` instead of `adamas-feedback`.
