const API_BASE = (window.location.protocol === "file:") ? "http://localhost:8000" : window.location.origin;

let allCustomerTransactions = [];
let accountNameMap = {};

// Date parsing helper to handle DD-MM-YYYY HH:MM or ISO formats
function parseDate(timeStr) {
    if (!timeStr) return new Date(0);
    try {
        const parts = timeStr.split(" ");
        if (parts.length > 0) {
            const datePart = parts[0];
            const timePart = parts[1] || "00:00:00";
            const dateParts = datePart.split("-");
            if (dateParts.length === 3) {
                if (dateParts[0].length === 4) {
                    return new Date(timeStr.replace(/-/g, "/"));
                } else {
                    const day = parseInt(dateParts[0], 10);
                    const month = parseInt(dateParts[1], 10) - 1;
                    const year = parseInt(dateParts[2], 10);
                    const timeParts = timePart.split(":");
                    const hour = parseInt(timeParts[0], 10) || 0;
                    const min = parseInt(timeParts[1], 10) || 0;
                    const sec = parseInt(timeParts[2], 10) || 0;
                    return new Date(year, month, day, hour, min, sec);
                }
            }
        }
    } catch (e) {
        console.error("Error parsing date: ", timeStr, e);
    }
    return new Date(timeStr);
}

document.addEventListener("DOMContentLoaded", async () => {
    await loadNameMapping();
    checkSession();
});

// Dynamic time-based greeting generator
function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
}

// Initials resolver for the avatar block
function getInitials(fullName) {
    if (!fullName) return "C";
    const parts = fullName.trim().split(/\s+/);
    if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return parts[0][0].toUpperCase();
}

async function loadNameMapping() {
    try {
        const res = await fetch(`${API_BASE}/api/customer/name_mapping`);
        if (res.ok) {
            accountNameMap = await res.json();
        }
    } catch (e) {
        console.error("Error loading customer name mapping:", e);
    }
}

// Resolves accounts to Customer Name (Account Number) or fallback
function resolveAccountName(accountNumber) {
    if (!accountNumber) return "Unknown Customer<br><span style='font-size: 11px; color: var(--text-muted); font-family: var(--font-data);'>(-)</span>";
    const cleanAcc = accountNumber.trim();
    if (accountNameMap[cleanAcc]) {
        return `${accountNameMap[cleanAcc]}<br><span style='font-size: 11px; color: var(--text-muted); font-family: var(--font-data);'>(${cleanAcc})</span>`;
    }
    return `Unknown Customer<br><span style='font-size: 11px; color: var(--text-muted); font-family: var(--font-data);'>(${cleanAcc})</span>`;
}

function checkSession() {
    console.log("checkSession started...");
    let email = sessionStorage.getItem("customer_email");
    let name = sessionStorage.getItem("customer_name");
    
    console.log("Initial sessionStorage values - email:", email, ", name:", name);
    
    const sessionStr = sessionStorage.getItem("customer_session") || localStorage.getItem("customer_session");
    console.log("sessionStr loaded:", sessionStr ? (sessionStr.substring(0, 100) + "...") : null);
    
    if (sessionStr && (!email || !name)) {
        try {
            const data = JSON.parse(sessionStr);
            console.log("Parsed sessionStr data:", data);
            if (data && data.customer) {
                email = data.customer.email;
                name = data.customer.customer_name;
                sessionStorage.setItem("customer_email", email);
                sessionStorage.setItem("customer_name", name);
                sessionStorage.setItem("customer_session", sessionStr);
                console.log("Session updated and synced: email =", email, ", name =", name);
            }
        } catch (e) {
            console.error("Error parsing customer_session payload:", e);
        }
    }
    
    const appContainer = document.getElementById("app-container");
    console.log("appContainer DOM element:", appContainer);
    console.log("Final check: email =", email, ", name =", name);
    
    if (email && name) {
        console.log("Session validated successfully! Rendering workspace...");
        appContainer.style.display = "flex";
        
        document.getElementById("welcome-message").innerText = `${getGreeting()}, ${name}`;
        document.getElementById("header-avatar").innerText = getInitials(name);
        
        loadCustomerData(email);
    } else {
        console.warn("Session missing or invalid. Redirecting back to landing page...");
        window.location.replace("/");
    }
}

function handleLogout() {
    sessionStorage.removeItem("customer_email");
    sessionStorage.removeItem("customer_name");
    sessionStorage.removeItem("customer_session");
    localStorage.removeItem("customer_session");
    
    showSection('home-pane');
    checkSession();
}

async function loadCustomerData(email) {
    try {
        // 1. Fetch Profile
        const profileRes = await fetch(`${API_BASE}/api/customer/profile?email=${encodeURIComponent(email)}`);
        if (!profileRes.ok) throw new Error("Failed to load customer profile.");
        const customer = await profileRes.json();
        
        const formattedBalance = "₹" + customer.balance.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        
        // Sync Top bar & header values
        const headerBal = document.getElementById("header-balance");
        if (headerBal) headerBal.innerText = formattedBalance;
        const accSub = document.getElementById("account-subtitle");
        if (accSub) accSub.innerText = `Account: ${customer.account_number}`;
        
        // Sync Profile view details
        const pId = document.getElementById("profile-id");
        if (pId) pId.innerText = customer.customer_id;
        const pName = document.getElementById("profile-name");
        if (pName) pName.innerText = customer.customer_name;
        const pEmail = document.getElementById("profile-email");
        if (pEmail) pEmail.innerText = customer.email;
        const pPhone = document.getElementById("profile-phone");
        if (pPhone) pPhone.innerText = customer.phone_number;
        const pAcc = document.getElementById("profile-account");
        if (pAcc) pAcc.innerText = customer.account_number;
        const pBal = document.getElementById("profile-balance");
        if (pBal) pBal.innerText = formattedBalance;
        
        // 2. Fetch Transactions
        const txnsRes = await fetch(`${API_BASE}/api/customer/transactions?email=${encodeURIComponent(email)}`);
        if (!txnsRes.ok) throw new Error("Failed to load customer transactions.");
        const transactions = await txnsRes.json();
        
        allCustomerTransactions = transactions;
        renderTransactions(transactions);
        renderNotifications();
        
        // Also load disputes
        loadMyDisputes();
    } catch (err) {
        console.error("Error loading workspace data:", err);
    }
}

function renderTransactions(txns) {
    // Sort transactions descending (latest first) based on time
    txns.sort((a, b) => parseDate(b.transaction_time) - parseDate(a.transaction_time));
    
    // Render Previous Transactions view
    renderTxnTable(txns);
    
    // Render Home Pane Recent Transactions (Limit to 5)
    const homeRecentTable = document.getElementById("home-recent-txns-table");
    if (homeRecentTable) {
        homeRecentTable.innerHTML = "";
        const recent = txns.slice(0, 5);
        if (recent.length === 0) {
            homeRecentTable.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">No recent transactions found.</td></tr>`;
        } else {
            recent.forEach(t => {
                const tr = document.createElement("tr");
                const isOutgoing = t.direction === "→" || t.direction === "OUTGOING";
                const formattedAmount = "₹" + t.transaction_amount.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                });
                
                let dateDisplay = t.transaction_time;
                try {
                    const parts = t.transaction_time.split(" ");
                    if (parts.length > 0) {
                        const dateParts = parts[0].split("-");
                        if (dateParts.length === 3) {
                            const day = parseInt(dateParts[0]);
                            const monthIndex = parseInt(dateParts[1]) - 1;
                            const year = dateParts[2];
                            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                            if (monthIndex >= 0 && monthIndex < 12) {
                                dateDisplay = `${day} ${monthNames[monthIndex]} ${year}`;
                            }
                        }
                    }
                } catch(e) {}
                
                const dirBadge = isOutgoing 
                    ? `<span class="badge" style="background: rgba(239,68,68,0.1); color: var(--severity-high); font-weight:600;"><i class="fas fa-arrow-up"></i> Debit</span>` 
                    : `<span class="badge" style="background: rgba(16,185,129,0.1); color: var(--severity-low); font-weight:600;"><i class="fas fa-arrow-down"></i> Credit</span>`;
                    
                const statusClass = t.status.toLowerCase();
                let statusBadge = '';
                if (statusClass === 'completed' || statusClass === 'transaction approved') {
                    statusBadge = `<span class="badge low">${t.status}</span>`;
                } else if (statusClass === 'processing' || statusClass === 'kyc verification required') {
                    statusBadge = `<span class="badge medium">${t.status}</span>`;
                } else if (statusClass === 'under_review' || statusClass === 'under review') {
                    statusBadge = `<span class="badge" style="background: var(--accent-light); color: var(--accent);">${t.status}</span>`;
                } else if (statusClass === 'held' || statusClass === 'account frozen' || statusClass === 'regulatory review') {
                    statusBadge = `<span class="badge high">${t.status}</span>`;
                } else {
                    statusBadge = `<span class="badge low">${t.status}</span>`;
                }
                
                tr.innerHTML = `
                    <td class="font-data" style="font-weight: 500;">${t.transaction_id.substring(0,8)}...</td>
                    <td style="color: var(--text-secondary);">${dateDisplay}</td>
                    <td>${dirBadge}</td>
                    <td style="color: var(--text-primary); font-weight: 500; line-height: 1.4;">${resolveAccountName(t.partner_account_number)}</td>
                    <td class="font-data" style="font-weight: 600; color: ${isOutgoing ? 'var(--text-primary)' : 'var(--severity-low)'};">${isOutgoing ? '-' : '+'}${formattedAmount}</td>
                    <td>${statusBadge}</td>
                `;
                homeRecentTable.appendChild(tr);
            });
        }
    }
    
    // Dynamic calculations for home dashboard stats relative to system date (June 21, 2026)
    const refDate = new Date(2026, 5, 21);
    let todayCredits = 0;
    let todayDebits = 0;
    
    txns.forEach(t => {
        const tDate = parseDate(t.transaction_time);
        if (tDate.getFullYear() === refDate.getFullYear() &&
            tDate.getMonth() === refDate.getMonth() &&
            tDate.getDate() === refDate.getDate()) {
            if (t.direction === "INCOMING") {
                todayCredits += t.transaction_amount;
            } else {
                todayDebits += t.transaction_amount;
            }
        }
    });
    
    const formattedBalanceEl = document.getElementById("header-balance");
    const formattedBalance = formattedBalanceEl ? formattedBalanceEl.innerText : "₹0.00";
    const homeBal = document.getElementById("home-balance");
    if (homeBal) homeBal.innerText = formattedBalance;
    const homeCred = document.getElementById("home-credits");
    if (homeCred) homeCred.innerText = "₹" + todayCredits.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
    const homeDeb = document.getElementById("home-debits");
    if (homeDeb) homeDeb.innerText = "₹" + todayDebits.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
    const homeTotal = document.getElementById("home-total-txns");
    if (homeTotal) homeTotal.innerText = txns.length.toString();

    // Populate support ticket transaction list and dispute transaction list
    const txnSelect = document.getElementById("ticket-txn-select");
    const disputeTxnSelect = document.getElementById("dispute-txn-id");
    
    if (txnSelect) {
        txnSelect.innerHTML = `<option value="">No Transaction Linked</option>`;
    }
    if (disputeTxnSelect) {
        disputeTxnSelect.innerHTML = `<option value="">Select a transaction to dispute</option>`;
    }
    
    txns.forEach(t => {
        const displayText = `${t.transaction_id.substring(0, 8)}... (₹${t.transaction_amount.toLocaleString('en-IN')})`;
        
        if (txnSelect) {
            const opt = document.createElement("option");
            opt.value = t.transaction_id;
            opt.innerText = displayText;
            txnSelect.appendChild(opt);
        }
        
        if (disputeTxnSelect) {
            const opt = document.createElement("option");
            opt.value = t.transaction_id;
            opt.innerText = displayText;
            disputeTxnSelect.appendChild(opt);
        }
    });
}

function renderTxnTable(txns) {
    const tableBody = document.getElementById("full-txn-history-table");
    if (!tableBody) return;
    tableBody.innerHTML = "";
    
    if (txns.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">No transactions found.</td></tr>`;
        return;
    }
    
    txns.forEach(t => {
        const tr = document.createElement("tr");
        const isOutgoing = t.direction === "→" || t.direction === "OUTGOING";
        const formattedAmount = "₹" + t.transaction_amount.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        
        let dateDisplay = t.transaction_time;
        try {
            const parts = t.transaction_time.split(" ");
            if (parts.length > 0) {
                const dateParts = parts[0].split("-");
                if (dateParts.length === 3) {
                    const day = parseInt(dateParts[0]);
                    const monthIndex = parseInt(dateParts[1]) - 1;
                    const year = dateParts[2];
                    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                    if (monthIndex >= 0 && monthIndex < 12) {
                        dateDisplay = `${day} ${monthNames[monthIndex]} ${year}`;
                    }
                }
            }
        } catch(e) {}
        
        const dirBadge = isOutgoing 
            ? `<span class="badge" style="background: rgba(239,68,68,0.1); color: var(--severity-high); font-weight:600;"><i class="fas fa-arrow-up"></i> Debit</span>` 
            : `<span class="badge" style="background: rgba(16,185,129,0.1); color: var(--severity-low); font-weight:600;"><i class="fas fa-arrow-down"></i> Credit</span>`;
            
        const statusClass = t.status.toLowerCase();
        let statusBadge = '';
        if (statusClass === 'completed' || statusClass === 'transaction approved') {
            statusBadge = `<span class="badge low">${t.status}</span>`;
        } else if (statusClass === 'processing' || statusClass === 'kyc verification required') {
            statusBadge = `<span class="badge medium">${t.status}</span>`;
        } else if (statusClass === 'under_review' || statusClass === 'under review') {
            statusBadge = `<span class="badge" style="background: var(--accent-light); color: var(--accent);">${t.status}</span>`;
        } else if (statusClass === 'held' || statusClass === 'account frozen' || statusClass === 'regulatory review') {
            statusBadge = `<span class="badge high">${t.status}</span>`;
        } else {
            statusBadge = `<span class="badge low">${t.status}</span>`;
        }
        
        tr.innerHTML = `
            <td class="font-data" style="font-weight: 500;">${t.transaction_id.substring(0,8)}...</td>
            <td style="color: var(--text-secondary);">${dateDisplay}</td>
            <td>${dirBadge}</td>
            <td style="color: var(--text-primary); font-weight: 500; line-height: 1.4;">${resolveAccountName(t.partner_account_number)}</td>
            <td class="font-data" style="font-weight: 600; color: ${isOutgoing ? 'var(--text-primary)' : 'var(--severity-low)'};">${isOutgoing ? '-' : '+'}${formattedAmount}</td>
            <td>${statusBadge}</td>
        `;
        tableBody.appendChild(tr);
    });
}

window.filterTxns = function() {
    const searchEl = document.getElementById("txn-search-history") || document.getElementById("txn-search");
    const searchVal = searchEl ? searchEl.value.trim().toLowerCase() : "";
    const dirFilter = document.getElementById("txn-filter-direction").value;
    const statusFilter = document.getElementById("txn-filter-status").value;
    
    const filtered = allCustomerTransactions.filter(t => {
        const cleanPartnerAcc = t.partner_account_number ? t.partner_account_number.toLowerCase() : "";
        const resolvedName = accountNameMap[t.partner_account_number] ? accountNameMap[t.partner_account_number].toLowerCase() : "";
        const txnId = t.transaction_id ? t.transaction_id.toLowerCase() : "";
        
        const matchesSearch = cleanPartnerAcc.includes(searchVal) || resolvedName.includes(searchVal) || txnId.includes(searchVal);
        const matchesDir = (dirFilter === "ALL") || (t.direction === dirFilter);
        const matchesStatus = (statusFilter === "ALL") || (t.status.toUpperCase() === statusFilter);
        
        return matchesSearch && matchesDir && matchesStatus;
    });
    
    renderTxnTable(filtered);
};

window.showSection = function(sectionId) {
    document.querySelectorAll(".content-pane")
        .forEach(p => p.classList.remove("active"));

    document.querySelectorAll(".nav-item, .mobile-nav-item")
        .forEach(n => n.classList.remove("active"));

    const targetPane = document.getElementById(sectionId);
    if (targetPane) {
        targetPane.classList.add("active");
    }

    document.querySelectorAll(`[data-section="${sectionId}"]`)
        .forEach(n => n.classList.add("active"));
};

window.switchTab = function(tabName) {
    window.showSection(`${tabName}-pane`);
};

// Beneficiary live validator
window.validateBeneficiaryInput = function() {
    const beneficiaryInput = document.getElementById("transfer-beneficiary").value.trim();
    const statusEl = document.getElementById("beneficiary-validation-status");
    if (!statusEl) return;
    
    if (!beneficiaryInput) {
        statusEl.style.display = "none";
        return;
    }
    
    statusEl.style.display = "block";
    if (accountNameMap[beneficiaryInput]) {
        statusEl.innerHTML = `🟢 Verified Beneficiary — ${accountNameMap[beneficiaryInput]}`;
        statusEl.style.color = "var(--severity-low)";
    } else {
        statusEl.innerHTML = `🟡 External Account`;
        statusEl.style.color = "var(--severity-medium)";
    }
};

// Transfer money process overrides
let activeTransferData = null;

window.showTransferConfirmation = function(event) {
    event.preventDefault();
    const beneficiaryInput = document.getElementById("transfer-beneficiary").value.trim();
    const amountInput = parseFloat(document.getElementById("transfer-amount").value);
    const typeInput = document.getElementById("transfer-type").value;
    const remarksInput = document.getElementById("transfer-remarks").value.trim();
    const errorEl = document.getElementById("transfer-error");
    
    errorEl.style.display = "none";
    errorEl.innerText = "";
    
    const senderAccountEl = document.getElementById("account-subtitle");
    const senderAccount = senderAccountEl ? senderAccountEl.innerText.replace("Account: ", "").trim() : "";
    
    if (senderAccount === beneficiaryInput) {
        errorEl.innerText = "Cannot transfer money to your own account.";
        errorEl.style.display = "block";
        return;
    }
    
    activeTransferData = {
        sender_account_number: senderAccount,
        beneficiary_account_number: beneficiaryInput,
        transaction_amount: amountInput,
        payment_type: typeInput,
        remarks: remarksInput
    };
    
    // Displays resolved counterparty name
    document.getElementById("confirm-beneficiary-display").innerHTML = resolveAccountName(beneficiaryInput);
    document.getElementById("confirm-amount-display").innerText = "₹" + amountInput.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
    document.getElementById("confirm-type-display").innerText = typeInput;
    document.getElementById("confirm-remarks-display").innerText = remarksInput || "-";

    const valDisplay = document.getElementById("confirm-validation-display");
    if (valDisplay) {
        if (accountNameMap[beneficiaryInput]) {
            valDisplay.innerHTML = `🟢 Verified Beneficiary — ${accountNameMap[beneficiaryInput]}`;
            valDisplay.style.color = "var(--severity-low)";
        } else {
            valDisplay.innerHTML = `🟡 External Account`;
            valDisplay.style.color = "var(--severity-medium)";
        }
    }
    
    document.getElementById("transfer-confirm-modal").style.display = "flex";
};

window.closeTransferConfirmation = function() {
    document.getElementById("transfer-confirm-modal").style.display = "none";
    activeTransferData = null;
};

window.executeTransfer = async function() {
    if (!activeTransferData) return;
    
    const errorEl = document.getElementById("transfer-error");
    errorEl.style.display = "none";
    errorEl.innerText = "";
    
    const payload = activeTransferData;
    window.closeTransferConfirmation();
    
    try {
        const response = await fetch(`${API_BASE}/api/customer/transfer`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || "Transfer failed.");
        }
        
        const resData = await response.json();
        
        // Add dynamic notification
        const beneficiaryName = accountNameMap[payload.beneficiary_account_number] || "External Account";
        const amtStr = "₹" + payload.transaction_amount.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        
        const txStatus = (resData.status || "").toUpperCase();
        if (txStatus === "PROCESSING" || txStatus === "UNDER_REVIEW") {
            window.addNotification("transaction", "Transfer Initiated", `${amtStr} sent to ${beneficiaryName}`);
            window.addNotification("security", "Transaction Warning", `Transaction under review`);
        } else {
            window.addNotification("transaction", "Transfer Successful", `${amtStr} sent to ${beneficiaryName}`);
        }
        
        // Reset forms
        document.getElementById("transfer-beneficiary").value = "";
        document.getElementById("transfer-amount").value = "";
        document.getElementById("transfer-remarks").value = "";
        const statusEl = document.getElementById("beneficiary-validation-status");
        if (statusEl) statusEl.style.display = "none";
        
        // Refresh mapping and data
        await loadNameMapping();
        const email = sessionStorage.getItem("customer_email");
        if (email) {
            await loadCustomerData(email);
        }
        
        window.showSection('home-pane');
    } catch (err) {
        errorEl.innerText = err.message;
        errorEl.style.display = "block";
    }
};

// Notifications implementation
window.toggleNotificationDropdown = function(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById("notification-dropdown");
    if (!dropdown) return;
    if (dropdown.style.display === "none" || !dropdown.style.display) {
        dropdown.style.display = "block";
    } else {
        dropdown.style.display = "none";
    }
};

window.clearUnreadDot = function(event) {
    if (event) event.stopPropagation();
    const dot = document.getElementById("notification-unread-dot");
    if (dot) dot.style.display = "none";
    localStorage.setItem("customer_notifications_read", "true");
};

function initNotifications() {
    let notifications = localStorage.getItem("customer_notifications");
    if (!notifications) {
        const defaultNotifications = [
            { id: 1, type: "system", title: "Welcome to FraudReasoner", message: "Welcome to FraudReasoner Customer Portal!", time: "21-06-2026 10:00" },
            { id: 2, type: "transaction", title: "Transfer Successful", message: "₹500 sent to Bhanu Teja", time: "21-06-2026 12:15" },
            { id: 3, type: "transaction", title: "Deposit Received", message: "₹1,20,000 received from Usha Srinivasan", time: "21-06-2026 14:30" },
            { id: 4, type: "transaction", title: "Transfer Sent", message: "₹25,000 sent to Sneha Menon", time: "21-06-2026 16:45" },
            { id: 5, type: "security", title: "Transaction Warning", message: "Transaction under review", time: "21-06-2026 16:45" },
            { id: 6, type: "security", title: "Security Alert", message: "Profile updated successfully", time: "21-06-2026 18:00" }
        ];
        localStorage.setItem("customer_notifications", JSON.stringify(defaultNotifications));
        localStorage.setItem("customer_notifications_read", "false");
    }
}

function renderNotifications() {
    initNotifications();
    const notifications = JSON.parse(localStorage.getItem("customer_notifications") || "[]");
    const readStatus = localStorage.getItem("customer_notifications_read");
    
    const dot = document.getElementById("notification-unread-dot");
    if (dot) {
        dot.style.display = (readStatus === "true") ? "none" : "block";
    }
    
    // Sort newest first
    notifications.sort((a, b) => b.id - a.id);
    
    // Render dropdown list
    const dropdownList = document.getElementById("notification-list");
    if (dropdownList) {
        dropdownList.innerHTML = "";
        if (notifications.length === 0) {
            dropdownList.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: var(--text-xs); padding: 1rem 0;">No new notifications.</div>`;
        } else {
            notifications.slice(0, 4).forEach(notif => {
                let icon = '<i class="fas fa-bell" style="color: var(--accent);"></i>';
                if (notif.type === "transaction") icon = '<i class="fas fa-exchange-alt" style="color: var(--accent);"></i>';
                else if (notif.type === "security") icon = '<i class="fas fa-shield-alt" style="color: var(--severity-high);"></i>';
                else if (notif.type === "system") icon = '<i class="fas fa-envelope" style="color: var(--severity-low);"></i>';
                
                const div = document.createElement("div");
                div.style.display = "flex";
                div.style.gap = "10px";
                div.style.alignItems = "flex-start";
                div.style.padding = "8px 0";
                div.style.borderBottom = "1px solid var(--border-primary)";
                div.innerHTML = `
                    <div style="margin-top: 2px;">${icon}</div>
                    <div style="flex: 1;">
                        <div style="font-size: var(--text-xs); font-weight: 600; color: var(--text-primary);">${notif.title}</div>
                        <div style="font-size: 10px; color: var(--text-secondary); margin-top: 2px;">${notif.message}</div>
                        <div style="font-size: 9px; color: var(--text-muted); margin-top: 4px; font-family: var(--font-data);">${notif.time}</div>
                    </div>
                `;
                dropdownList.appendChild(div);
            });
        }
    }
    
    // Render notifications pane
    const txPane = document.getElementById("pane-notifications-transactions");
    const secPane = document.getElementById("pane-notifications-security");
    const sysPane = document.getElementById("pane-notifications-system");
    
    if (txPane) txPane.innerHTML = "";
    if (secPane) secPane.innerHTML = "";
    if (sysPane) sysPane.innerHTML = "";
    
    notifications.forEach(notif => {
        let targetPane = null;
        let borderStyle = "";
        if (notif.type === "transaction") {
            targetPane = txPane;
            borderStyle = "border-left: 3px solid var(--accent);";
        } else if (notif.type === "security") {
            targetPane = secPane;
            borderStyle = "border-left: 3px solid var(--severity-high);";
        } else if (notif.type === "system") {
            targetPane = sysPane;
            borderStyle = "border-left: 3px solid var(--severity-low);";
        }
        
        if (targetPane) {
            const item = document.createElement("div");
            item.className = "surface";
            item.style.padding = "1rem";
            item.style.borderRadius = "var(--radius-md)";
            item.style.border = "1px solid var(--border-primary)";
            item.style.marginBottom = "0.75rem";
            item.style.display = "flex";
            item.style.flexDirection = "column";
            item.style.gap = "4px";
            item.setAttribute("style", `${item.getAttribute("style") || ""} ${borderStyle}`);
            item.innerHTML = `
                <div style="font-size: var(--text-xs); font-weight: 700; color: var(--text-primary);">${notif.title}</div>
                <div style="font-size: var(--text-xs); color: var(--text-secondary);">${notif.message}</div>
                <div style="font-size: 9px; color: var(--text-muted); font-family: var(--font-data); margin-top: 4px;">${notif.time}</div>
            `;
            targetPane.appendChild(item);
        }
    });
    
    if (txPane && txPane.children.length === 0) {
        txPane.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: var(--text-xs); padding: 2rem 0;">No transaction notifications.</div>`;
    }
    if (secPane && secPane.children.length === 0) {
        secPane.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: var(--text-xs); padding: 2rem 0;">No security alerts.</div>`;
    }
    if (sysPane && sysPane.children.length === 0) {
        sysPane.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: var(--text-xs); padding: 2rem 0;">No system messages.</div>`;
    }
}

window.addNotification = function(type, title, message) {
    initNotifications();
    const notifications = JSON.parse(localStorage.getItem("customer_notifications") || "[]");
    const maxId = notifications.reduce((max, n) => n.id > max ? n.id : max, 0);
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const hr = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const timeStr = `${day}-${month}-${year} ${hr}:${min}`;
    
    notifications.push({
        id: maxId + 1,
        type: type,
        title: title,
        message: message,
        time: timeStr
    });
    localStorage.setItem("customer_notifications", JSON.stringify(notifications));
    localStorage.setItem("customer_notifications_read", "false");
    renderNotifications();
};

// CSV & PDF downloads
window.downloadStatement = function(type) {
    if (type === 'PDF') {
        alert("Coming Soon");
        return;
    }
    
    if (type === 'CSV') {
        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "Transaction ID,Date,Direction,Counterparty,Amount,Status\n";
        
        allCustomerTransactions.forEach(t => {
            const isOutgoing = t.direction === "→" || t.direction === "OUTGOING";
            const dir = isOutgoing ? "DEBIT" : "CREDIT";
            const partner = t.partner_account_number;
            const amount = t.transaction_amount;
            const status = t.status;
            const date = t.transaction_time;
            const id = t.transaction_id;
            
            const row = [id, date, dir, partner, amount, status].map(val => `"${String(val).replace(/"/g, '""')}"`).join(",");
            csvContent += row + "\n";
        });
        
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `statement_${sessionStorage.getItem("customer_email") || "account"}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
};

// Change Password mock handler
window.handleMockPasswordChange = function(event) {
    event.preventDefault();
    const newPass = document.getElementById("new-password").value;
    const confirmPass = document.getElementById("confirm-password").value;
    if (newPass !== confirmPass) {
        alert("Passwords do not match!");
        return;
    }
    alert("Password changed successfully!");
    window.addNotification("security", "Security Alert", "Profile updated successfully");
    event.target.reset();
};

// UPI PIN Reset mock handler
window.handleMockPinReset = function(event) {
    event.preventDefault();
    alert("UPI PIN reset successfully!");
    window.addNotification("security", "Security Alert", "UPI PIN updated successfully");
    event.target.reset();
};

// Enable 2FA toggle mock
window.toggle2FAMock = function(event) {
    const isChecked = event.target.checked;
    alert(`Two-Factor Authentication (2FA) ${isChecked ? 'enabled' : 'disabled'}!`);
    window.addNotification("security", "Security Alert", `2FA ${isChecked ? 'enabled' : 'disabled'}`);
};

// Update Limits from range slider
window.updateLimitsFromSlider = function() {
    const slider = document.getElementById("limit-custom-slider");
    const sliderVal = document.getElementById("limit-slider-val");
    const dailyMax = document.getElementById("limit-daily-max");
    const dailyBar = document.getElementById("limit-daily-bar");
    
    if (!slider) return;
    
    const val = parseInt(slider.value, 10);
    const formattedVal = "₹" + val.toLocaleString('en-IN');
    
    if (sliderVal) sliderVal.innerText = formattedVal;
    if (dailyMax) dailyMax.innerText = formattedVal;
    
    const dailySpent = 25000;
    const percentage = Math.min(100, Math.max(0, (dailySpent / val) * 100));
    if (dailyBar) dailyBar.style.width = `${percentage}%`;
};

// FAQ filter search
window.filterFAQAccordion = function() {
    const searchInput = document.getElementById("faq-search");
    if (!searchInput) return;
    const filter = searchInput.value.toLowerCase();
    const faqItems = document.querySelectorAll("#faq-accordion-list details");
    
    faqItems.forEach(item => {
        const text = item.textContent.toLowerCase();
        if (text.includes(filter)) {
            item.style.display = "";
        } else {
            item.style.display = "none";
        }
    });
};

// Support Ticket mock handler
window.handleSupportTicketSubmit = function(event) {
    event.preventDefault();
    const category = document.getElementById("ticket-category").value;
    const desc = document.getElementById("ticket-desc").value.trim();
    
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const dateStr = `${year}${month}${day}`;
    
    let counter = parseInt(localStorage.getItem("ticket_counter") || "0", 10) + 1;
    localStorage.setItem("ticket_counter", counter);
    const ticketId = `TICKET-${dateStr}-${String(counter).padStart(3, '0')}`;
    
    const successEl = document.getElementById("ticket-success-message");
    if (successEl) {
        successEl.innerText = `Support Ticket filed successfully!\nTicket ID: ${ticketId}\nCategory: ${category}\nWe will review your issue and respond shortly.`;
        successEl.style.display = "block";
    }
    
    window.addNotification("system", "Ticket Created", `Support ticket ${ticketId} has been created.`);
    event.target.reset();
};

// Preferences mock handler
window.togglePreferencesMock = function(type) {
    alert(`${type} preference updated!`);
    window.addNotification("security", "Preferences Changed", `${type} preference updated successfully.`);
};

// =====================================
// Dispute Logic
// =====================================

window.loadMyDisputes = async function() {
    try {
        const email = sessionStorage.getItem("customer_email") || "";
        const res = await fetch(`${API_BASE}/api/disputes/queue?role=customer&username=${encodeURIComponent(email)}`);
        const data = await res.json();
        const tbody = document.getElementById("my-disputes-table");
        if (!tbody) return;
        
        if (data.status !== 'success' || !data.data || data.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">No disputes found.</td></tr>`;
            return;
        }
        
        tbody.innerHTML = data.data.map(d => {
            let statusBadge = '';
            let actionButton = '';
            
            if (d.status === 'Unassigned') {
                statusBadge = `<span class="badge" style="background: var(--severity-high); color: white;">Pending Review</span>`;
            } else if (d.status === 'Assigned') {
                statusBadge = `<span class="badge low">Under Investigation</span>`;
            } else if (d.status === 'Under Review') {
                statusBadge = `<span class="badge low">Under Investigation</span>`;
            } else if (d.status === 'Pending_Senior_Review') {
                statusBadge = `<span class="badge" style="background: #F59E0B; color: white;">Senior Review</span>`;
            } else if (d.status === 'Resolved') {
                statusBadge = `<span class="badge" style="background: #10B981; color: white;">Resolved</span>`;
                actionButton = `<button class="btn btn-outline" style="font-size: 11px; padding: 4px 8px; white-space: nowrap;" onclick="viewDisputeDetails('${d.dispute_id}')">View</button>`;
            } else if (d.status === 'Rejected') {
                statusBadge = `<span class="badge" style="background: #EF4444; color: white;">Rejected</span>`;
                actionButton = `<button class="btn btn-outline" style="font-size: 11px; padding: 4px 8px; white-space: nowrap;" onclick="viewDisputeDetails('${d.dispute_id}')">View</button>`;
            } else {
                statusBadge = `<span class="badge low">${d.status}</span>`;
            }
            
            return `
                <tr>
                    <td class="font-data">${d.dispute_id}</td>
                    <td class="font-data">${d.transaction_id}</td>
                    <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis;">${d.reason}</td>
                    <td>${statusBadge}</td>
                    <td style="white-space: nowrap;">${d.created_at.split('T')[0]}</td>
                    <td style="text-align: right; white-space: nowrap;">${actionButton}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error("Error loading disputes:", err);
    }
};

window.handleDisputeSubmit = async function(event) {
    event.preventDefault();
    const txnId = document.getElementById("dispute-txn-id").value.trim();
    const reason = document.getElementById("dispute-reason").value;
    const desc = document.getElementById("dispute-desc").value.trim();
    const customerEmail = sessionStorage.getItem("customer_email") || "";
    
    try {
        const response = await fetch(`${API_BASE}/api/disputes`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                transaction_id: txnId,
                reason: reason,
                description: desc,
                customer_email: customerEmail
            })
        });
        
        if (!response.ok) {
            throw new Error("Failed to submit dispute.");
        }
        
        const resData = await response.json();
        alert(`Dispute submitted successfully! Ticket ID: ${resData.dispute_id}`);
        window.addNotification("system", "Dispute Raised", `Dispute ticket ${resData.dispute_id} raised for transaction ${txnId}.`);
        
        event.target.reset();
        loadMyDisputes();
    } catch (err) {
        alert(err.message);
    }
};

window.closeDisputeDetailsModal = function() {
    const modal = document.getElementById('dispute-details-overlay');
    if (modal) {
        modal.remove();
    }
};

window.viewDisputeDetails = async function(disputeId) {
    try {
        const email = sessionStorage.getItem("customer_email") || "";
        const res = await fetch(`${API_BASE}/api/disputes/queue?role=customer&username=${encodeURIComponent(email)}`);
        const data = await res.json();
        const dispute = data.data.find(d => d.dispute_id === disputeId);
        
        if (!dispute) {
            alert("Dispute not found");
            return;
        }
        
        // Map status cleanly to customer-facing labels
        let statusLabel = 'Under Investigation';
        if (dispute.status === 'Unassigned') {
            statusLabel = 'Pending Review';
        } else if (dispute.status === 'Resolved' || dispute.status === 'RESOLVED') {
            statusLabel = 'Resolved';
        } else if (dispute.status === 'Rejected' || dispute.status === 'REJECTED') {
            statusLabel = 'Rejected';
        }

        // 1. Current Status Section
        let statusHtml = `
            <div style="margin-bottom: 1.5rem; padding: 1rem; background: var(--bg-secondary); border-radius: 8px; border: 1px solid var(--border-primary); display: flex; align-items: center; justify-content: space-between;">
                <span style="font-weight: 600; color: var(--text-primary); font-size: 0.95rem;">Current Status</span>
                <span class="badge ${statusLabel === 'Resolved' ? 'low' : (statusLabel === 'Pending Review' ? 'medium' : 'high')}" style="padding: 6px 12px; font-size: 0.8rem; font-weight: 600; text-transform: uppercase;">
                    ${statusLabel}
                </span>
            </div>
        `;

        // 2. Timeline Section
        let timelineHtml = '';
        if (dispute.timeline && dispute.timeline.length > 0) {
            timelineHtml = `
                <div style="margin-bottom: 1.5rem;">
                    <h4 style="margin: 0 0 1rem 0; color: var(--text-primary); font-size: 0.95rem; font-weight: 600; border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-history" style="color: var(--accent); margin-right: 6px;"></i> Investigation Progress</h4>
                    <div style="display: flex; flex-direction: column; gap: 1rem; border-left: 2px solid var(--border-primary); padding-left: 1.25rem; margin-left: 0.5rem; position: relative;">
            `;
            dispute.timeline.forEach((event, idx) => {
                const isLast = idx === dispute.timeline.length - 1;
                const eventDate = event.timestamp ? new Date(event.timestamp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A';
                timelineHtml += `
                    <div style="position: relative; padding-bottom: ${isLast ? '0' : '0.5rem'};">
                        <div style="position: absolute; left: -1.65rem; top: 0.25rem; width: 10px; height: 10px; border-radius: 50%; background: ${isLast ? 'var(--accent)' : 'var(--border-secondary)'}; border: 2px solid white; box-shadow: 0 0 0 2px ${isLast ? 'var(--accent)' : 'var(--border-secondary)'};"></div>
                        <div style="font-weight: 600; font-size: 0.85rem; color: ${isLast ? 'var(--text-primary)' : 'var(--text-muted)'};">${event.title}</div>
                        <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">${eventDate}</div>
                    </div>
                `;
            });
            timelineHtml += `
                    </div>
                </div>
            `;
        }

        // 3. Final Resolution Section
        let resolutionHtml = '';
        if (dispute.status === 'Resolved' || dispute.status === 'RESOLVED') {
            const dateStr = dispute.resolution_date ? new Date(dispute.resolution_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A';
            let resMsg = dispute.customer_resolution_message;
            if (!resMsg) {
                resMsg = "After reviewing the transaction and supporting evidence, we determined that the transaction was legitimate and no unauthorized activity was identified.";
            }
            const formattedMsg = resMsg.replace(/\n/g, "<br>");
            resolutionHtml = `
                <div style="margin-bottom: 1.5rem; padding: 1.25rem; background: var(--bg-secondary); border-radius: 8px; border: 1px solid var(--border-primary);">
                    <h4 style="margin: 0 0 0.75rem 0; color: var(--text-primary); font-size: 0.95rem; font-weight: 600;"><i class="fas fa-check-circle" style="color: green; margin-right: 6px;"></i> Final Resolution</h4>
                    <div style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.6; display: flex; flex-direction: column; gap: 0.5rem;">
                        <div><strong>Date:</strong> ${dateStr}</div>
                        <div><strong>Resolution Message:</strong><br><span style="color: var(--text-primary); font-weight: 500;">${formattedMsg}</span></div>
                    </div>
                </div>
            `;
        }

        // 4. Bank Operations Decision Section (if applicable)
        let bankOpsHtml = '';
        if (dispute.bank_requests && dispute.bank_requests.length > 0) {
            const executedReq = dispute.bank_requests.find(r => r.status === 'EXECUTED');
            if (executedReq) {
                const reqDate = executedReq.execution_timestamp ? new Date(executedReq.execution_timestamp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A';
                
                let resMsg = '';
                if (executedReq.action === 'Freeze Account') {
                    resMsg = 'Suspicious activity was confirmed during investigation.<br>Security restrictions were applied to protect your account.';
                } else if (executedReq.action === 'Enhanced KYC') {
                    resMsg = 'Additional identity verification is required before the dispute can be closed.';
                } else if (executedReq.action === 'File SAR') {
                    resMsg = 'Your dispute has been escalated for regulatory review. Our compliance team is conducting additional verification.';
                } else if (executedReq.action === 'Approve Transaction') {
                    resMsg = 'After reviewing the transaction and supporting evidence, we determined that the transaction was legitimate and no unauthorized activity was identified.';
                } else {
                    resMsg = dispute.customer_resolution_message || '';
                }
                
                bankOpsHtml = `
                    <div style="margin-bottom: 1.5rem; padding: 1.25rem; background: var(--bg-secondary); border-radius: 8px; border: 1px solid var(--border-primary);">
                        <h4 style="margin: 0 0 0.75rem 0; color: var(--text-primary); font-size: 0.95rem; font-weight: 600;"><i class="fas fa-university" style="color: var(--accent); margin-right: 6px;"></i> Bank Operations Decision</h4>
                        <div style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.6; display: flex; flex-direction: column; gap: 0.5rem;">
                            <div><strong>Action:</strong> <span style="color: var(--text-primary); font-weight: 600;">${executedReq.action}</span></div>
                            <div><strong>Date:</strong> ${reqDate}</div>
                            <div><strong>Resolution Message:</strong><br><span style="color: var(--text-primary); font-weight: 500;">${resMsg}</span></div>
                        </div>
                    </div>
                `;
            }
        }
        
        const modalHtml = `
            <div id="dispute-details-overlay" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 1000;" onclick="closeDisputeDetailsModal()">
                <div style="background: white; padding: 2rem; border-radius: 16px; max-width: 500px; width: 90%; max-height: 90vh; overflow-y: auto; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04); border: 1px solid var(--border-primary);" onclick="event.stopPropagation()">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; border-bottom: 1px solid var(--border-primary); padding-bottom: 0.75rem;">
                        <h3 style="margin: 0; color: var(--text-primary); font-size: 1.15rem; font-weight: 700;">Dispute Ticket Details</h3>
                        <span style="font-size: 0.85rem; color: var(--text-muted); font-family: monospace; font-weight: 600;">${dispute.dispute_id}</span>
                    </div>
                    ${statusHtml}
                    ${timelineHtml}
                    ${resolutionHtml}
                    ${bankOpsHtml}
                    <button class="btn btn-primary" style="margin-top: 0.5rem; width: 100%; padding: 12px; border-radius: 8px; font-weight: 600;" onclick="closeDisputeDetailsModal()">Close Details</button>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    } catch (err) {
        console.error("Error loading dispute details:", err);
        alert("Error loading dispute details");
    }
};

// Click outside handler for dropdown auto-dismissal
document.addEventListener("click", (e) => {
    const dropdown = document.getElementById("notification-dropdown");
    const bellContainer = document.getElementById("notification-bell-container");
    if (dropdown && bellContainer && !bellContainer.contains(e.target)) {
        dropdown.style.display = "none";
    }
});
