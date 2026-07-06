// FraudReasoner Main App Logic - Pure Light Theme Edition
let currentUserProfile = null;
let currentInvestigatingCase = null;
let queuePollInterval = null;
let currentAssignmentTab = 'global';   // JA queue tab: 'global' | 'mine'
let currentManagerQueueFilter = 'all'; // FM filter: 'all' | 'unassigned' | 'under_review' | 'closed'

// ==========================================
// 1. AUTHENTICATION & THEME
// ==========================================
let selectedRole = null;

function showLoginModal() {
    document.getElementById('login-modal').style.display = 'flex';
    showRoleSelection();
}

function showRoleSelection() {
    selectedRole = null;
    document.getElementById('login-role-selection').style.display = 'block';
    document.getElementById('login-form-container').style.display = 'none';
}

function selectRole(role) {
    selectedRole = role;
    document.getElementById('login-role-selection').style.display = 'none';
    document.getElementById('login-form-container').style.display = 'block';
    
    const title = document.getElementById('login-title');
    const emailLabel = document.getElementById('email-label');
    const emailInput = document.getElementById('login-email');
    const passwordInput = document.getElementById('login-password');
    const demoContainer = document.getElementById('demo-credentials-container');
    const err = document.getElementById('login-error');
    
    emailInput.value = '';
    passwordInput.value = '';
    err.style.display = 'none';
    
    if (role === 'customer') {
        title.innerText = 'Customer Login';
        emailLabel.innerText = 'Email Address';
        emailInput.placeholder = 'email@fraudreasoner.com';
        demoContainer.innerHTML = `
            <p style="font-size: var(--text-xs); font-weight: 600; color: var(--text-muted); margin-bottom: 0.75rem; text-transform: uppercase; letter-spacing: 1px;">Demo Customer Accounts</p>
            <div style="display: flex; flex-direction: column; gap: 0.5rem;">
                <div class="demo-badge-row" onclick="fillAndSubmitCustomer('bhanu@fraudreasoner.com', 'welcome123')">
                    <strong>Bhanu Teja</strong><br><span style="font-size: 11px; color: var(--text-muted);">bhanu@fraudreasoner.com / welcome123</span>
                </div>
                <div class="demo-badge-row" onclick="fillAndSubmitCustomer('usha@fraudreasoner.com', 'welcome123')">
                    <strong>Usha Srinivasan</strong><br><span style="font-size: 11px; color: var(--text-muted);">usha@fraudreasoner.com / welcome123</span>
                </div>
                <div class="demo-badge-row" onclick="fillAndSubmitCustomer('sneha@fraudreasoner.com', 'welcome123')">
                    <strong>Sneha Menon</strong><br><span style="font-size: 11px; color: var(--text-muted);">sneha@fraudreasoner.com / welcome123</span>
                </div>
            </div>
        `;
    } else {
        let displayName = '';
        let demoEmail = '';
        if (role === 'fraud_manager') { displayName = 'Fraud Manager'; demoEmail = 'manager@bank.com'; }
        else if (role === 'junior_analyst') { displayName = 'Junior Analyst'; demoEmail = 'analyst@bank.com'; }
        else if (role === 'senior_analyst') { displayName = 'Senior Analyst'; demoEmail = 'senior@bank.com'; }
        else if (role === 'bank_ops') { displayName = 'Banking Operations'; demoEmail = 'ops@fraudreasoner.com'; }
        
        title.innerText = displayName + ' Login';
        emailLabel.innerText = 'Work Email';
        emailInput.placeholder = 'name@bank.com';
        demoContainer.innerHTML = `
            <p style="font-size: var(--text-xs); font-weight: 600; color: var(--text-muted); margin-bottom: 0.75rem; text-transform: uppercase; letter-spacing: 1px;">Demo Account</p>
            <div class="demo-badge-row" onclick="fillAndSubmitAnalyst('${demoEmail}', 'demo123')">
                <strong>${displayName}</strong><br><span style="font-size: 11px; color: var(--text-muted);">${demoEmail} / demo123</span>
            </div>
        `;
    }
}

window.fillAndSubmitCustomer = function(email, password) {
    document.getElementById('login-email').value = email;
    document.getElementById('login-password').value = password;
    const form = document.querySelector('#login-form-container form');
    const event = new Event('submit', { cancelable: true });
    form.dispatchEvent(event);
};

window.fillAndSubmitAnalyst = function(email, password) {
    document.getElementById('login-email').value = email;
    document.getElementById('login-password').value = password;
    const form = document.querySelector('#login-form-container form');
    const event = new Event('submit', { cancelable: true });
    form.dispatchEvent(event);
};

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-btn');
    const err = document.getElementById('login-error');
    
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Authenticating...';
    btn.disabled = true;
    err.style.display = 'none';
    
    if (selectedRole !== 'customer') {
        let role = null;
        let name = '';
        
        if (email.startsWith('manager')) { role = 'fraud_manager'; name = 'Fraud Manager'; }
        else if (email.startsWith('analyst') || email.startsWith('junior')) { role = 'junior_analyst'; name = 'Junior Analyst'; }
        else if (email.startsWith('senior')) { role = 'senior_analyst'; name = 'Senior Analyst'; }
        else if (email.startsWith('ops')) { role = 'bank_ops'; name = 'Bank Operations'; }
        
        if (role) {
            await new Promise(r => setTimeout(r, 600));
            currentUserProfile = { role: role, full_name: name };
            document.getElementById('login-modal').style.display = 'none';
            document.getElementById('landing-view').style.display = 'none';
            
            // Redirect banking operations to separate portal
            if (role === 'bank_ops') {
                window.location.href = '/banking-operations';
                return;
            }
            
            document.getElementById('app-layout').style.display = 'flex';
            initRoleRouter();
            return;
        } else {
            err.innerText = 'Invalid credentials.';
            err.style.display = 'block';
            btn.innerHTML = 'Sign In';
            btn.disabled = false;
        }
    } else {
        // Authenticate real customer account against /api/customer/login
        try {
            const res = await fetch('/api/customer/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email, password: password })
            });
            if (!res.ok) {
                const errData = await res.json();
                throw new Error(errData.detail || "Invalid email or password.");
            }
            const data = await res.json();
            const dataStr = JSON.stringify(data);
            
            console.log("Login Success: storing customer session...");
            console.log("Setting customer_email:", data.customer.email);
            console.log("Setting customer_name:", data.customer.customer_name);
            
            sessionStorage.setItem("customer_email", data.customer.email);
            sessionStorage.setItem("customer_name", data.customer.customer_name);
            sessionStorage.setItem("customer_session", dataStr);
            localStorage.setItem("customer_session", dataStr);
            
            console.log("sessionStorage check:", sessionStorage.getItem("customer_session"));
            console.log("localStorage check:", localStorage.getItem("customer_session"));
            
            window.location.href = '/customer.html';
        } catch (error) {
            err.innerText = error.message || "Database connection error.";
            err.style.display = 'block';
            btn.innerHTML = 'Sign In';
            btn.disabled = false;
        }
    }
}

function mockSession(role, name) {
    currentUserProfile = { role: role, full_name: name };
    document.getElementById('login-modal').style.display = 'none';
    document.getElementById('landing-view').style.display = 'none';
    document.getElementById('app-layout').style.display = 'flex';
    
    initRoleRouter();
}

function logout() {
    currentUserProfile = null;
    if (queuePollInterval) clearInterval(queuePollInterval);
    document.getElementById('app-layout').style.display = 'none';
    document.getElementById('landing-view').style.display = 'flex';
}

// ==========================================
// 2. ROUTING & SIDEBAR
// ==========================================
const ROLE_CONFIGS = {
    customer: {
        nav: [
            { id: 'c_home', label: 'Home', icon: 'fa-home' },
            { id: 'c_transfer', label: 'Transfer Money', icon: 'fa-exchange-alt' },
            { id: 'c_history', label: 'Previous Transactions', icon: 'fa-history' },
            { id: 'c_support', label: 'Help & Support', icon: 'fa-question-circle' }
        ],
        defaultView: 'c_transfer'
    },
    fraud_manager: {
        nav: [
            { id: 'fm_dashboard', label: 'Dashboard', icon: 'fa-chart-line' },
            { id: 'fm_pattern_hub', label: 'Pattern Intelligence', icon: 'fa-project-diagram' },
            { id: 'fm_statistical', label: 'Statistical Dashboard', icon: 'fa-chart-bar' },
            { id: 'fm_txns', label: 'Transactions', icon: 'fa-list' },
            { id: 'fm_highrisk', label: 'High risk transactions', icon: 'fa-fire' },
            { id: 'fm_assigned', label: 'Assigned tasks', icon: 'fa-tasks' },
            { id: 'fm_analysts', label: 'Analysts', icon: 'fa-users' },
            { id: 'fm_disputes', label: 'Dispute management', icon: 'fa-balance-scale' }
        ],
        defaultView: 'fm_pattern_hub'
    },
    junior_analyst: {
        nav: [
            { id: 'ja_home', label: 'Home', icon: 'fa-home' },
            { id: 'ja_dashboard', label: 'Dashboard', icon: 'fa-chart-pie' },
            { id: 'ja_assigned', label: 'Assigned transactions', icon: 'fa-list-check' },
            { id: 'ja_workspace', label: 'Investigation workspace', icon: 'fa-microscope' },
            { id: 'ja_disputes', label: 'Dispute resolution', icon: 'fa-balance-scale' },
            { id: 'ja_training', label: 'Training mode', icon: 'fa-graduation-cap' }
        ],
        defaultView: 'ja_dashboard'
    },
    senior_analyst: {
        nav: [
            { id: 'sa_dashboard', label: 'Dashboard', icon: 'fa-chart-bar' },
            { id: 'sa_escalated', label: 'Escalated cases', icon: 'fa-exclamation-triangle' },
            { id: 'sa_disputes', label: 'Dispute escalations', icon: 'fa-balance-scale' },
            { id: 'sa_approvals', label: 'Junior Approvals', icon: 'fa-check-circle' },
            { id: 'sa_history', label: 'Completed Reviews', icon: 'fa-history' }
        ],
        defaultView: 'sa_escalated'
    },
    bank_ops: {
        nav: [
            { id: 'bo_dashboard', label: 'Dashboard', icon: 'fa-chart-bar' },
            { id: 'bo_disputes', label: 'Dispute Actions', icon: 'fa-balance-scale' },
            { id: 'bo_holds', label: 'Account holds', icon: 'fa-lock' },
            { id: 'bo_approvals', label: 'Action Approvals', icon: 'fa-check-double' },
            { id: 'bo_frozen', label: 'Frozen Accounts', icon: 'fa-snowflake' },
            { id: 'bo_reversals', label: 'Reversals ledger', icon: 'fa-undo' },
            { id: 'bo_exports', label: 'Compliance exports', icon: 'fa-file-export' },
            { id: 'bo_health', label: 'Model health', icon: 'fa-heartbeat' },
            { id: 'bo_rules', label: 'System rules', icon: 'fa-cogs' }
        ],
        defaultView: 'bo_holds'
    }
};

function initRoleRouter() {
    const config = ROLE_CONFIGS[currentUserProfile.role];
    const sidebar = document.getElementById('sidebar');
    
    let navHtml = `
        <div style="padding: 0 1.5rem 2rem 1.5rem; display: flex; align-items: center; gap: 10px; font-family: var(--font-display); font-size: 20px; font-weight: 600; color: var(--accent);">
            <i class="fas fa-shield-alt"></i> FraudReasoner
        </div>
        <div class="sidebar-nav">
    `;
    
    config.nav.forEach(item => {
        navHtml += `<a class="nav-item" id="nav-${item.id}" onclick="navigate('${item.id}')"><i class="fas ${item.icon}"></i> ${item.label}</a>`;
    });
    
    
    if (currentUserProfile.role === 'fraud_manager') {
        navHtml += `
            <div id="sidebar-queue-counters" style="padding: 1rem 1.5rem; margin-top: 1rem; border-top: 1px solid var(--border-primary); display: flex; flex-direction: column; gap: 8px;">
                <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: var(--text-muted); font-weight: 600; margin-bottom: 4px;">Queue Workloads</div>
                <div style="display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--text-secondary);"><span>Needs Attention</span><span class="font-data" id="counter-attention" style="font-weight: 600; color: var(--severity-high);">0</span></div>
                <div style="display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--text-secondary);"><span>Assigned to Junior</span><span class="font-data" id="counter-junior" style="font-weight: 600; color: var(--accent);">0</span></div>
                <div style="display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--text-secondary);"><span>Under Review</span><span class="font-data" id="counter-review" style="font-weight: 600; color: var(--severity-medium);">0</span></div>
                <div style="display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--text-secondary);"><span>Escalated</span><span class="font-data" id="counter-escalated" style="font-weight: 600; color: var(--severity-high);">0</span></div>
                <div style="display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--text-secondary);"><span>Closed</span><span class="font-data" id="counter-closed" style="font-weight: 600; color: var(--severity-low);">0</span></div>
            </div>
        `;
    }

    navHtml += `</div>`;
    navHtml += `<a class="nav-item" onclick="logout()"><i class="fas fa-sign-out-alt"></i> Logout</a>`;
    
    sidebar.innerHTML = navHtml;
    navigate(config.defaultView);
}

function navigate(viewId) {
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    const activeNav = document.getElementById('nav-' + viewId);
    if(activeNav) activeNav.classList.add('active');
    
    const mainContent = document.getElementById('main-content');
    mainContent.innerHTML = ''; // Clear current
    
    if (queuePollInterval) {
        clearInterval(queuePollInterval);
        queuePollInterval = null;
    }
    
    // Wire every single view so nothing says "Coming Soon"
    switch(viewId) {
        case 'c_transfer': renderCustomerTransferView(mainContent); break;
        case 'c_home':
        case 'c_history': renderCustomerHistoryView(mainContent); break;
        case 'c_support': renderCustomerSupportView(mainContent); break;
        
        case 'fm_dashboard': renderManagerDashboardView(mainContent); break;
        case 'fm_pattern_hub': renderPatternHubView(mainContent); break;
        case 'fm_statistical': renderStatisticalDashboardView(mainContent); break;
        case 'fm_txns': renderManagerAllTxnsView(mainContent); break;
        case 'fm_highrisk': renderManagerHighRiskTxnsView(mainContent); break;
        case 'fm_assigned': fetchAndRenderQueue(mainContent, 'fraud_manager', 'Assigned tasks', false); break;
        case 'fm_analysts': renderManagerAnalystsView(mainContent); break;
        case 'fm_disputes': renderDisputesQueueView(mainContent, 'Dispute management'); break;
        
        case 'ja_dashboard': renderJuniorDashboard(mainContent); break;
        case 'ja_assigned': fetchAndRenderQueue(mainContent, 'junior_analyst', 'Assigned transactions'); break;
        case 'ja_home': fetchAndRenderQueue(mainContent, 'junior_analyst', 'Assigned transactions'); break;
        case 'ja_workspace': renderInvestigationWorkspace(mainContent); break;
        case 'ja_disputes': renderDisputeResolutionView(mainContent); break;
        case 'ja_training': renderTrainingModeView(mainContent); break;
        
        case 'sa_escalated': 
            window.currentAssignmentTab = 'all';
            fetchAndRenderQueue(mainContent, 'senior_analyst', 'Escalated cases'); 
            break;
        case 'sa_dashboard': renderSeniorDashboard(mainContent); break;
        case 'sa_disputes': renderDisputeResolutionView(mainContent, true); break; // Senior variant
        case 'sa_approvals': renderJuniorApprovalsView(mainContent); break;
        case 'sa_history': 
            window.currentAssignmentTab = 'history';
            fetchAndRenderQueue(mainContent, 'senior_analyst', 'Completed Reviews'); 
            break;
        
        case 'bo_dashboard': renderBankOpsPatternView(mainContent); break;
        case 'bo_disputes': renderBankOpsDisputesView(mainContent); break;
        case 'bo_holds': renderBankOpsHoldsView(mainContent); break;
        case 'bo_approvals': renderBankOpsApprovalsView(mainContent); break;
        case 'bo_frozen': renderBankOpsFrozenView(mainContent); break;
        case 'bo_reversals': renderBankOpsReversalsView(mainContent); break;
        case 'bo_exports': renderBankOpsExportsView(mainContent); break;
        case 'bo_health': renderBankOpsHealthView(mainContent); break;
        case 'bo_rules': renderBankOpsRulesView(mainContent); break;
        
        default: 
            // Fallback for any totally unwired view
            mainContent.innerHTML = `<h2 class="font-display">Loaded Component</h2><p class="text-muted">Component dynamically loaded.</p>`;
    }
}

// ==========================================
// 3. REUSABLE COMPONENTS
// ==========================================

function StatusBadge(state) {
    let cls = 'badge ';
    let label = state;
    if (state === 'UNDER_REVIEW' || state === 'ESCALATED') { cls += 'medium'; label = 'Under review'; }
    else if (state === 'APPROVED' || state === 'CLEARED' || state === 'RESOLVED') { cls += 'low'; label = state === 'RESOLVED' ? 'Resolved' : 'Approved'; }
    else if (state === 'CONFIRMED_FRAUD' || state === 'HELD' || state === 'REJECTED') { cls += 'high'; label = state === 'HELD' ? 'Held' : (state === 'REJECTED' ? 'Rejected' : 'Confirmed fraud'); }
    else if (state === 'OPEN') { cls += 'medium'; label = 'Open'; }
    else { cls += 'low'; label = state; }
    return `<span class="${cls}">${label}</span>`;
}

function SignalStrip(features) {
    let html = '<div class="signal-strip-container">';
    Object.keys(features).slice(0, 4).forEach(key => {
        let val = features[key];
        let w = Math.min(Math.abs(val) * 100, 100) + '%';
        let dirClass = val > 0 ? 'up' : 'down';
        let sign = val > 0 ? '+' : '';
        html += `
            <div class="signal-row">
                <div class="signal-label">${key}</div>
                <div class="signal-bar-bg">
                    <div class="signal-bar-fill ${dirClass}" style="width: ${w}"></div>
                </div>
                <div class="signal-val">${sign}${val.toFixed(2)}</div>
            </div>
        `;
    });
    html += '</div>';
    return html;
}

// ==========================================
// 4. VIEWS: CUSTOMER PORTAL
// ==========================================
function renderCustomerTransferView(container) {
    container.innerHTML = `
        <div style="max-width: 600px; margin: 0 auto; padding-top: 2rem;">
            <h2 class="font-display text-display" style="margin-bottom: 2rem;">Transfer Money</h2>
            <div class="surface" style="padding: 2rem;">
                <div style="margin-bottom: 1.5rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">To Account Number</label>
                    <input type="text" value="ACC9701082207" placeholder="Account Number">
                </div>
                <div style="margin-bottom: 1.5rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Amount ($)</label>
                    <input type="number" id="transfer-amount" value="25000" style="font-size: 24px; padding: 1rem;">
                </div>
                <div style="margin-bottom: 2rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Payment Type</label>
                    <select id="transfer-type"><option>Wire</option><option>UPI</option></select>
                </div>
                <button class="btn btn-primary" style="width: 100%; padding: 1rem; font-size: var(--text-lg);" onclick="executeRealTransfer()">Send Money</button>
                <div id="transfer-msg" style="margin-top: 1.5rem; display: none; padding: 1rem; border-radius: var(--radius-sm);"></div>
            </div>
        </div>
    `;
    
    window.executeRealTransfer = async function() {
        const amt = document.getElementById('transfer-amount').value;
        const msg = document.getElementById('transfer-msg');
        msg.style.display = 'block';
        msg.style.background = 'var(--bg-tertiary)';
        msg.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
        
        setTimeout(() => {
            msg.style.background = '#FEF3C7';
            msg.style.color = '#F59E0B';
            msg.innerHTML = `<strong>Transaction Under Review</strong><br>Transaction ID: TXN${Math.floor(Math.random()*100000)}<br><br>Expected Resolution: 15 minutes.`;
        }, 1500);
    };
}

function renderCustomerHistoryView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading transaction history...</p></div>`;
    
    const customerEmail = sessionStorage.getItem("customer_email");
    if (!customerEmail) {
        container.innerHTML = `<div style="color: var(--severity-high);">Customer session not found. Please login again.</div>`;
        return;
    }
    
    fetch(`/api/customer/transactions?email=${encodeURIComponent(customerEmail)}`)
        .then(r => r.json())
        .then(data => {
            const transactions = data.transactions || [];
            
            if (transactions.length === 0) {
                container.innerHTML = `
                    <h1 class="font-display" style="margin-bottom: 2rem;">Previous Transactions</h1>
                    <div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">
                        <i class="fas fa-receipt" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                        <p>No transactions found for your account.</p>
                    </div>
                `;
                return;
            }
            
            const rowsHtml = transactions.map(txn => {
                const date = txn.transaction_time ? new Date(txn.transaction_time).toLocaleDateString() : 'Unknown';
                const description = txn.to_account_number ? `Transfer to ${txn.to_account_number}` : 'Transaction';
                const amount = txn.transaction_amount ? `$${parseFloat(txn.transaction_amount).toFixed(2)}` : '$0.00';
                const status = txn.review_status || 'Unknown';
                
                return `
                    <tr>
                        <td>${date}</td>
                        <td>${description}</td>
                        <td class="font-data">${amount}</td>
                        <td>${StatusBadge(status)}</td>
                    </tr>
                `;
            }).join('');
            
            container.innerHTML = `
                <h1 class="font-display" style="margin-bottom: 2rem;">Previous Transactions</h1>
                <div class="surface" style="padding: 0;">
                    <table class="data-table">
                        <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading transactions: ${e.message}</div>`;
        });
}

function renderCustomerSupportView(container) {
    const customerEmail = sessionStorage.getItem("customer_email");
    
    container.innerHTML = `
        <h1 class="font-display" style="margin-bottom: 2rem;">Help & Support</h1>
        
        <div class="dashboard-grid" style="grid-template-columns: 1fr 1fr; gap: 2rem; margin-bottom: 2rem;">
            <div class="surface" style="padding: 1.5rem;">
                <h3 style="margin-bottom: 1rem;">Raise a Dispute</h3>
                <p class="text-muted" style="margin-bottom: 1.5rem;">If you do not recognize a transaction or sent the wrong amount, please file a dispute.</p>
                
                <div style="margin-bottom: 1rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Transaction ID</label>
                    <input type="text" id="dispute-txn-id" placeholder="Enter transaction ID" style="width: 100%;">
                </div>
                
                <div style="margin-bottom: 1rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Dispute Reason</label>
                    <select id="dispute-reason" style="width: 100%;">
                        <option value="wrong_amount">Wrong amount</option>
                        <option value="wrong_recipient">Wrong recipient</option>
                        <option value="not_me">Not me / Fraud</option>
                        <option value="other">Other</option>
                    </select>
                </div>
                
                <div style="margin-bottom: 1.5rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Description</label>
                    <textarea id="dispute-description" rows="3" placeholder="Please provide details about the dispute..." style="width: 100%;"></textarea>
                </div>
                
                <button class="btn btn-primary" style="width: 100%;" onclick="submitDispute()">Submit Dispute</button>
                <div id="dispute-message" style="margin-top: 1rem; display: none;"></div>
            </div>
            
            <div class="surface" style="padding: 1.5rem;">
                <h3 style="margin-bottom: 1rem;">My Tickets</h3>
                <p class="text-muted" style="margin-bottom: 1.5rem;">Track the status of your disputes and support requests.</p>
                
                <div id="tickets-list" style="display: flex; flex-direction: column; gap: 1rem;">
                    <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                        <i class="fas fa-ticket-alt" style="font-size: 2rem; margin-bottom: 0.5rem; opacity: 0.5;"></i>
                        <p>No active tickets</p>
                    </div>
                </div>
            </div>
        </div>
        
        <div class="surface" style="padding: 1.5rem;">
            <h3 style="margin-bottom: 1rem;">Frequently Asked Questions</h3>
            <div style="display: flex; flex-direction: column; gap: 1rem;">
                <div style="border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem;">
                    <strong style="display: block; margin-bottom: 0.5rem;">Why was my transaction flagged?</strong>
                    <p class="text-muted" style="font-size: var(--text-sm);">Transactions are flagged by our fraud detection system when they show unusual patterns. This is a security measure to protect your account.</p>
                </div>
                <div style="border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem;">
                    <strong style="display: block; margin-bottom: 0.5rem;">How long does review take?</strong>
                    <p class="text-muted" style="font-size: var(--text-sm);">Most transactions are reviewed within 15 minutes. Complex cases may take up to 24 hours.</p>
                </div>
                <div>
                    <strong style="display: block; margin-bottom: 0.5rem;">What happens during a dispute?</strong>
                    <p class="text-muted" style="font-size: var(--text-sm);">Our fraud team will investigate the transaction and contact you if additional information is needed. You can track the status in the My Tickets section above.</p>
                </div>
            </div>
        </div>
    `;
    
    // Load customer's disputes/tickets
    if (customerEmail) {
        loadCustomerTickets();
    }
    
    window.submitDispute = async function() {
        const txnId = document.getElementById('dispute-txn-id').value.trim();
        const reason = document.getElementById('dispute-reason').value;
        const description = document.getElementById('dispute-description').value.trim();
        const msgDiv = document.getElementById('dispute-message');
        
        if (!txnId || !description) {
            msgDiv.style.display = 'block';
            msgDiv.style.background = '#FEE2E2';
            msgDiv.style.color = '#EF4444';
            msgDiv.innerHTML = 'Please fill in all required fields.';
            return;
        }
        
        msgDiv.style.display = 'block';
        msgDiv.style.background = 'var(--bg-secondary)';
        msgDiv.style.color = 'var(--text-primary)';
        msgDiv.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting dispute...';
        
        try {
            const res = await fetch('/api/disputes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    transaction_id: txnId,
                    reason: reason,
                    description: description,
                    customer_email: customerEmail
                })
            });
            
            const data = await res.json();
            
            if (res.ok) {
                msgDiv.style.background = '#D1FAE5';
                msgDiv.style.color = '#10B981';
                msgDiv.innerHTML = `<strong>Dispute Submitted Successfully</strong><br>Ticket ID: ${data.dispute_id}<br>We will review your case within 24 hours.`;
                
                // Clear form
                document.getElementById('dispute-txn-id').value = '';
                document.getElementById('dispute-description').value = '';
                
                // Reload tickets
                loadCustomerTickets();
            } else {
                throw new Error(data.detail || 'Failed to submit dispute');
            }
        } catch (e) {
            msgDiv.style.background = '#FEE2E2';
            msgDiv.style.color = '#EF4444';
            msgDiv.innerHTML = `Error: ${e.message}`;
        }
    };
    
    window.loadCustomerTickets = async function() {
        try {
            // For demo, we'll create mock tickets based on customer's transactions
            const res = await fetch(`/api/customer/transactions?email=${encodeURIComponent(customerEmail)}`);
            const data = await res.json();
            const transactions = data.transactions || [];
            
            // Filter transactions that could have disputes (under review, high risk, etc.)
            const disputedTxns = transactions.filter(txn => 
                txn.review_status === 'Under Review' || 
                txn.review_status === 'Escalated' ||
                txn.risk_score > 70
            );
            
            const ticketsList = document.getElementById('tickets-list');
            
            if (disputedTxns.length === 0) {
                ticketsList.innerHTML = `
                    <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                        <i class="fas fa-ticket-alt" style="font-size: 2rem; margin-bottom: 0.5rem; opacity: 0.5;"></i>
                        <p>No active tickets</p>
                    </div>
                `;
                return;
            }
            
            const ticketsHtml = disputedTxns.map(txn => {
                const ticketId = `TKT-${txn.transaction_id.slice(-4)}`;
                const status = txn.review_status === 'Under Review' ? 'IN_REVIEW' : 'OPEN';
                const date = txn.transaction_time ? new Date(txn.transaction_time).toLocaleDateString() : 'Unknown';
                
                return `
                    <div style="border: 1px solid var(--border-primary); border-radius: var(--radius-sm); padding: 1rem;">
                        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.5rem;">
                            <strong class="font-data">${ticketId}</strong>
                            ${StatusBadge(status)}
                        </div>
                        <div style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 0.5rem;">
                            Transaction: ${txn.transaction_id} • ${date}
                        </div>
                        <div style="font-size: var(--text-sm);">
                            ${txn.primary_flag || 'Fraud review required'}
                        </div>
                    </div>
                `;
            }).join('');
            
            ticketsList.innerHTML = ticketsHtml;
        } catch (e) {
            console.error('Error loading tickets:', e);
        }
    };
}

// ==========================================
// 5. VIEWS: FRAUD MANAGER DASHBOARD
// ==========================================
function renderManagerDashboardView(container) {
    container.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
            <h1 class="font-display">Dashboard</h1>
            <div class="font-data text-sm text-muted">FM001 • FRAUD MANAGER</div>
        </div>
        
        <div class="dashboard-grid">
            <div class="surface" style="padding: 1.5rem;">
                <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem;">Today's Customer Transactions</div>
                <div class="font-display text-display" id="dash-total"><i class="fas fa-spinner fa-spin" style="font-size: 1.5rem; color: var(--text-muted);"></i></div>
            </div>
            <div class="surface" style="padding: 1.5rem;">
                <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem; color: var(--severity-high);">Today's High Risk Cases</div>
                <div class="font-display text-display" style="color: var(--severity-high);" id="dash-high"><i class="fas fa-spinner fa-spin" style="font-size: 1.5rem; color: var(--text-muted);"></i></div>
            </div>
            <div class="surface" style="padding: 1.5rem;">
                <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem; color: var(--severity-medium);">Today's Under Review Cases</div>
                <div class="font-display text-display" style="color: var(--severity-medium);" id="dash-review"><i class="fas fa-spinner fa-spin" style="font-size: 1.5rem; color: var(--text-muted);"></i></div>
            </div>
            <div class="surface" style="padding: 1.5rem;">
                <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem; color: var(--severity-low);">Today's Closed Cases</div>
                <div class="font-display text-display" style="color: var(--severity-low);" id="dash-closed"><i class="fas fa-spinner fa-spin" style="font-size: 1.5rem; color: var(--text-muted);"></i></div>
            </div>
        </div>
        
        <div class="surface" style="padding: 1.5rem; margin-bottom: 2rem;">
            <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">Daily Briefing — Generated by LLM</div>
            <p style="font-size: var(--text-sm);" id="dash-briefing"><i class="fas fa-spinner fa-spin" style="margin-right: 0.5rem;"></i>Analyzing case volume and active investigations...</p>
        </div>
        
        <div class="investigation-grid">
            <div class="surface" style="padding: 0;">
                <div style="padding: 1.5rem; border-bottom: 1px solid var(--border-primary); display: flex; justify-content: space-between;">
                    <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px;">High Risk Active Queue</div>
                    <a href="#" onclick="navigate('fm_highrisk')" style="font-size: var(--text-xs); font-weight: 600;">VIEW ALL</a>
                </div>
                <table class="data-table">
                    <thead><tr><th>Transaction</th><th>Customer</th><th>Amount</th><th>Score</th><th>Assigned to</th></tr></thead>
                    <tbody id="fm-highrisk-tbody">
                        <tr><td colspan="5" style="text-align:center;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>
                    </tbody>
                </table>
            </div>
            
            <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                <div class="surface" style="padding: 0;">
                    <div style="padding: 1.5rem; border-bottom: 1px solid var(--border-primary);">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px;">Analyst Workload Heatmap</div>
                    </div>
                    <div style="padding: 1.5rem;">
                        <div id="workload-heatmap" style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin-bottom: 1rem;">
                            <!-- Heatmap will be generated dynamically -->
                        </div>
                        <div style="display: flex; justify-content: space-between; font-size: 11px; color: var(--text-muted);">
                            <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
                        </div>
                    </div>
                    <table class="data-table">
                        <thead><tr><th>Analyst</th><th>Open Cases</th><th>Closed Today</th><th>Workload</th></tr></thead>
                        <tbody id="fm-workload-tbody">
                            <tr><td colspan="4" style="text-align:center;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>
                        </tbody>
                    </table>
                </div>

                <!-- Recent Activity Panel -->
                <div class="surface" style="padding: 0;">
                    <div style="padding: 1.5rem; border-bottom: 1px solid var(--border-primary);">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px;">Recent Activity</div>
                    </div>
                    <div id="fm-recent-activity" style="padding: 1.5rem; display: flex; flex-direction: column; gap: 1rem;">
                        <div class="text-muted text-sm" style="text-align: center;"><i class="fas fa-spinner fa-spin"></i> Loading activity...</div>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    // Fetch dynamic stats from backend
    fetch('/api/dashboard/stats')
        .then(res => res.json())
        .then(data => {
            if(data.error) {
                console.error(data.error);
                return;
            }
            const elTotal = document.getElementById('dash-total');
            if (elTotal) elTotal.innerText = data.today_customer.toLocaleString();
            const elHigh = document.getElementById('dash-high');
            if (elHigh) elHigh.innerText = data.today_high.toLocaleString();
            const elReview = document.getElementById('dash-review');
            if (elReview) elReview.innerText = data.today_review.toLocaleString();
            const elClosed = document.getElementById('dash-closed');
            if (elClosed) elClosed.innerText = data.today_closed.toLocaleString();
            const elBriefing = document.getElementById('dash-briefing');
            if (elBriefing) elBriefing.innerText = data.briefing;
        })
        .catch(err => console.error("Error fetching stats:", err));
        
    // Load high risk from backend
    fetch('/api/transactions/queue?role=junior_analyst')
    .then(r=>r.json())
    .then(data => {
        let html = '';
        if(data.data) {
            const highRisk = data.data.filter(c => c.score >= 40);
            highRisk.slice(0, 5).forEach(c => {
                const assigned = c.assigned_to || 'Unassigned';
                const tid = c.transaction_id || c.id || '';
                const src = c.transaction_source || (tid.startsWith('TXN-') && tid.endsWith('-M') ? 'CUSTOMER_PORTAL' : 'DATASET');
                const symbol = src === 'CUSTOMER_PORTAL' ? '₹' : '$';
                const formattedAmount = symbol + parseFloat(c.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 });
                html += `<tr><td class="font-data">${tid}</td><td>${c.customer_name}</td><td class="font-data">${formattedAmount}</td><td><span class="badge high">HIGH (${c.score})</span></td><td class="text-muted">${assigned}</td></tr>`;
            });
            if (highRisk.length === 0) {
                html = `<tr><td colspan="5" style="text-align:center; padding: 1rem; color: var(--text-muted);">No high risk cases found.</td></tr>`;
            }
        }
        const elHighriskTbody = document.getElementById('fm-highrisk-tbody');
        if (elHighriskTbody) elHighriskTbody.innerHTML = html;
    });

    // Populate Recent Activity panel
    fetch('/api/transactions')
    .then(r => r.json())
    .then(data => {
        const customerTxns = data.filter(t => t.transaction_source === 'CUSTOMER_PORTAL');
        let html = '';
        if (customerTxns.length > 0) {
            customerTxns.slice(0, 5).forEach(c => {
                const elapsed = timeAgo(c.created_at || c.timestamp);
                const score = c.risk_score || 0;
                let riskLabel = 'LOW';
                let riskClass = 'low';
                if (score >= 70) { riskLabel = 'HIGH'; riskClass = 'high'; }
                else if (score >= 40) { riskLabel = 'MEDIUM'; riskClass = 'medium'; }
                
                const statusLabel = c.review_status || c.state || 'PENDING_TRIAGE';
                
                html += `
                    <div style="padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-primary); display: flex; flex-direction: column; gap: 4px;">
                        <div style="display: flex; justify-content: space-between; font-weight: 500; font-size: var(--text-sm);">
                            <span>${c.customer_name} → ${c.beneficiary_name || 'Unknown'}</span>
                            <span class="font-data" style="font-weight: 600; color: var(--text-primary);">₹${parseFloat(c.amount).toLocaleString('en-IN')}</span>
                        </div>
                        <div style="display: flex; gap: 8px; align-items: center; font-size: 11px;">
                            <span class="badge ${riskClass}" style="padding: 2px 6px; border-radius: 4px; font-weight: 600;">${riskLabel} (${score})</span>
                            <span class="badge" style="padding: 2px 6px; border-radius: 4px; background: var(--bg-tertiary); color: var(--text-secondary); font-weight: 500;">${statusLabel}</span>
                            <span style="color: var(--text-muted); margin-left: auto;">${elapsed}</span>
                        </div>
                    </div>
                `;
            });
        } else {
            html = '<div class="text-muted text-sm" style="text-align: center; padding: 1rem;">No recent customer portal activity.</div>';
        }
        const elRecent = document.getElementById('fm-recent-activity');
        if (elRecent) elRecent.innerHTML = html;
    }).catch(err => {
        console.error("Error loading activity:", err);
        const elRecent = document.getElementById('fm-recent-activity');
        if (elRecent) elRecent.innerHTML = '<div class="text-muted text-sm" style="text-align: center;">Failed to load activity.</div>';
    });
    
    // Load analyst workload data
    loadAnalystWorkload();
    
    // Update sidebar counters
    updateSidebarQueueCounters();
}

function loadAnalystWorkload() {
    // Mock analysts for demo - in production, this would come from a profiles table
    const analysts = ['Junior Analyst A', 'Junior Analyst B', 'Junior Analyst C', 'Senior Analyst'];
    
    Promise.all(analysts.map(analyst => {
        return fetch(`/api/transactions/queue?role=junior_analyst&analyst_name=${encodeURIComponent(analyst)}`)
            .then(r => r.json())
            .then(data => ({
                name: analyst,
                open: data.data ? data.data.length : 0
            }));
    })).then(workloads => {
        // Generate workload heatmap
        const heatmapContainer = document.getElementById('workload-heatmap');
        let heatmapHtml = '';
        
        // Generate 7 days of mock data (in production, this would be real historical data)
        workloads.forEach(analyst => {
            for (let day = 0; day < 7; day++) {
                // Random workload intensity for demo
                const intensity = Math.random();
                let bgColor = 'var(--bg-secondary)';
                if (intensity > 0.8) bgColor = 'var(--severity-high)';
                else if (intensity > 0.5) bgColor = '#FEF3C7';
                else if (intensity > 0.3) bgColor = '#D1FAE5';
                
                heatmapHtml += `<div style="aspect-ratio: 1; background: ${bgColor}; border-radius: 2px;" title="${analyst} - Day ${day + 1}"></div>`;
            }
        });
        
        if (heatmapContainer) heatmapContainer.innerHTML = heatmapHtml;
        
        // Generate workload table
        const tbody = document.getElementById('fm-workload-tbody');
        let tableHtml = '';
        
        workloads.forEach(analyst => {
            const closedToday = Math.floor(Math.random() * 15); // Mock closed count
            const workloadPercent = Math.min(analyst.open * 10, 100);
            let workloadColor = 'var(--severity-low)';
            if (workloadPercent > 70) workloadColor = 'var(--severity-high)';
            else if (workloadPercent > 40) workloadColor = '#FEF3C7';
            
            tableHtml += `
                <tr>
                    <td>${analyst.name}</td>
                    <td class="font-data">${analyst.open}</td>
                    <td class="font-data">${closedToday}</td>
                    <td>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <div style="flex: 1; height: 8px; background: var(--bg-secondary); border-radius: 4px; overflow: hidden;">
                                <div style="width: ${workloadPercent}%; height: 100%; background: ${workloadColor};"></div>
                            </div>
                            <span style="font-size: 11px; color: var(--text-muted);">${workloadPercent}%</span>
                        </div>
                    </td>
                </tr>
            `;
        });
        
        if (tbody) tbody.innerHTML = tableHtml;
    }).catch(err => {
        console.error('Error loading workload:', err);
        const elTbody = document.getElementById('fm-workload-tbody');
        if (elTbody) elTbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color: var(--severity-high);">Error loading workload data</td></tr>';
    });
}

function renderManagerAllTxnsView(container) {
    container.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
            <h1 class="font-display">All Transactions</h1>
        </div>

        <!-- Filter Panel -->
        <div class="surface" style="padding: 1rem; margin-bottom: 1.5rem; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); display: flex; gap: 1rem; flex-wrap: wrap; align-items: center; background: white; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
            
            <!-- Search -->
            <div style="flex: 1; min-width: 250px; position: relative;">
                <i class="fas fa-search" style="position: absolute; left: 1rem; top: 50%; transform: translateY(-50%); color: var(--text-muted);"></i>
                <input type="text" id="txn-search" placeholder="Search by name, account, beneficiary or metadata..." style="width: 100%; padding: 0.6rem 1rem 0.6rem 2.5rem; border: 1px solid var(--border-primary); border-radius: var(--radius-md); font-size: var(--text-sm); outline: none; transition: all 0.2s; box-shadow: inset 0 1px 2px rgba(0,0,0,0.02);">
            </div>
            
            <!-- Date Range -->
            <div style="width: 160px; position: relative;">
                <select id="txn-date-select" style="width: 100%; padding: 0.6rem 2rem 0.6rem 1rem; border: 1px solid var(--border-primary); border-radius: var(--radius-md); font-size: var(--text-sm); appearance: none; background: white; cursor: pointer; outline: none; transition: border-color 0.2s;">
                    <option value="ALL">All Time</option>
                    <option value="TODAY">Today</option>
                    <option value="YESTERDAY">Yesterday</option>
                    <option value="LAST_7_DAYS">Last 7 Days</option>
                    <option value="LAST_30_DAYS">Last 30 Days</option>
                    <option value="CUSTOM">Custom Range...</option>
                </select>
                <i class="fas fa-chevron-down" style="position: absolute; right: 1rem; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; font-size: 0.8rem;"></i>
            </div>
            
            <!-- Risk Level -->
            <div style="width: 140px; position: relative;">
                <select id="txn-risk-select" style="width: 100%; padding: 0.6rem 2rem 0.6rem 1rem; border: 1px solid var(--border-primary); border-radius: var(--radius-md); font-size: var(--text-sm); appearance: none; background: white; cursor: pointer; outline: none; transition: border-color 0.2s;">
                    <option value="ALL">All Risks</option>
                    <option value="HIGH">High Risk</option>
                    <option value="MEDIUM">Medium Risk</option>
                    <option value="LOW">Low Risk</option>
                </select>
                <i class="fas fa-chevron-down" style="position: absolute; right: 1rem; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; font-size: 0.8rem;"></i>
            </div>
            
            <!-- Review Status -->
            <div style="width: 160px; position: relative;">
                <select id="txn-status-select" style="width: 100%; padding: 0.6rem 2rem 0.6rem 1rem; border: 1px solid var(--border-primary); border-radius: var(--radius-md); font-size: var(--text-sm); appearance: none; background: white; cursor: pointer; outline: none; transition: border-color 0.2s;">
                    <option value="ALL">All Statuses</option>
                    <option value="PENDING_TRIAGE">Pending Triage</option>
                    <option value="ASSIGNED_TO_JUNIOR">Assigned to Junior</option>
                    <option value="UNDER_REVIEW">Under Review</option>
                    <option value="ESCALATED_TO_SENIOR">Escalated to Senior</option>
                    <option value="ESCALATED TO MANAGER">Escalated to Manager</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="APPROVED">Approved</option>
                    <option value="CONFIRMED_FRAUD">Confirmed Fraud</option>
                </select>
                <i class="fas fa-chevron-down" style="position: absolute; right: 1rem; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; font-size: 0.8rem;"></i>
            </div>
            
            <!-- Custom Date Container -->
            <div id="txn-custom-date-container" style="display: none; align-items: center; gap: 0.5rem; padding-left: 0.5rem; border-left: 1px solid var(--border-primary);">
                <input type="date" id="txn-start-date" style="padding: 0.6rem; border: 1px solid var(--border-primary); border-radius: var(--radius-md); font-size: var(--text-sm); outline: none;">
                <span style="color: var(--text-muted); font-size: var(--text-sm);">to</span>
                <input type="date" id="txn-end-date" style="padding: 0.6rem; border: 1px solid var(--border-primary); border-radius: var(--radius-md); font-size: var(--text-sm); outline: none;">
            </div>
        </div>

        <!-- Table Panel Wrapper preventing border/corner clipping -->
        <div class="surface" style="padding: 0; overflow: hidden; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); margin-bottom: 2rem; background: var(--bg-primary);">
            <div style="overflow-x: auto; width: 100%;">
                <table class="data-table" style="width: 100%; border-collapse: collapse; border: none; margin: 0;">
                    <thead>
                        <tr style="border-bottom: 1px solid var(--border-primary); background: var(--bg-secondary);">
                            <th style="padding-left: 1.5rem; text-align: left; padding-top: 1rem; padding-bottom: 1rem;">Created At</th>
                            <th style="text-align: left; padding-top: 1rem; padding-bottom: 1rem;">Sender</th>
                            <th style="text-align: left; padding-top: 1rem; padding-bottom: 1rem;">Beneficiary</th>
                            <th style="text-align: left; padding-top: 1rem; padding-bottom: 1rem;">Amount</th>
                            <th style="text-align: left; padding-top: 1rem; padding-bottom: 1rem;">Risk Score</th>
                            <th style="text-align: left; padding-top: 1rem; padding-bottom: 1rem;">Assigned To</th>
                            <th style="text-align: left; padding-top: 1rem; padding-bottom: 1rem;">Status</th>
                            <th style="text-align: right; padding-right: 1.5rem; padding-top: 1rem; padding-bottom: 1rem;">Actions</th>
                        </tr>
                    </thead>
                    <tbody id="fm-alltxns-tbody">
                        <tr><td colspan="8" style="text-align:center; padding: 2rem;"><i class="fas fa-spinner fa-spin"></i> Loading transactions cache...</td></tr>
                    </tbody>
                </table>
            </div>
            <div id="fm-alltxns-pagination"></div>
        </div>
    `;

    let allTransactions = [];
    let currentPage = 1;
    const pageSize = 10;

    const searchInput = document.getElementById('txn-search');
    const dateSelect = document.getElementById('txn-date-select');
    const riskSelect = document.getElementById('txn-risk-select');
    const statusSelect = document.getElementById('txn-status-select');
    const customDateContainer = document.getElementById('txn-custom-date-container');
    const startDateInput = document.getElementById('txn-start-date');
    const endDateInput = document.getElementById('txn-end-date');

    // Event listeners
    searchInput.addEventListener('input', runFiltersAndSort);
    riskSelect.addEventListener('change', runFiltersAndSort);
    statusSelect.addEventListener('change', runFiltersAndSort);
    dateSelect.addEventListener('change', () => {
        if (dateSelect.value === 'CUSTOM') {
            customDateContainer.style.display = 'flex';
        } else {
            customDateContainer.style.display = 'none';
        }
        runFiltersAndSort();
    });
    startDateInput.addEventListener('change', runFiltersAndSort);
    endDateInput.addEventListener('change', runFiltersAndSort);

    // Helper functions for dates
    function parseDate(dStr) {
        if (!dStr || dStr === 'Unknown' || dStr === 'NULL') return new Date(0);
        dStr = String(dStr).trim();
        
        // Try DD-MM-YYYY or DD/MM/YYYY
        const matchDMY = dStr.match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
        if (matchDMY) {
            const day = parseInt(matchDMY[1], 10);
            const month = parseInt(matchDMY[2], 10) - 1;
            const year = parseInt(matchDMY[3], 10);
            const hour = matchDMY[4] ? parseInt(matchDMY[4], 10) : 0;
            const min = matchDMY[5] ? parseInt(matchDMY[5], 10) : 0;
            const sec = matchDMY[6] ? parseInt(matchDMY[6], 10) : 0;
            return new Date(year, month, day, hour, min, sec);
        }
        
        const parsed = new Date(dStr);
        if (isNaN(parsed.getTime())) return new Date(0);
        return parsed;
    }

    function isSameDay(d1, d2) {
        return d1.getFullYear() === d2.getFullYear() &&
               d1.getMonth() === d2.getMonth() &&
               d1.getDate() === d2.getDate();
    }

    function runFiltersAndSort() {
        let filtered = [...allTransactions];

        // Search Filter
        const query = searchInput.value.toLowerCase().trim();
        if (query) {
            filtered = filtered.filter(t => 
                String(t.transaction_id || t.id || '').toLowerCase().includes(query) ||
                String(t.customer_name || '').toLowerCase().includes(query) ||
                String(t.from_account_number || '').toLowerCase().includes(query) ||
                String(t.to_account_number || '').toLowerCase().includes(query) ||
                String(t.beneficiary_name || '').toLowerCase().includes(query) ||
                String(t.primary_flag || '').toLowerCase().includes(query)
            );
        }



        // Risk Dropdown Filter
        const rLvl = riskSelect.value;
        if (rLvl === 'HIGH') {
            filtered = filtered.filter(t => (t.risk_score || 0) >= 70);
        } else if (rLvl === 'MEDIUM') {
            filtered = filtered.filter(t => (t.risk_score || 0) >= 40 && (t.risk_score || 0) < 70);
        } else if (rLvl === 'LOW') {
            filtered = filtered.filter(t => (t.risk_score || 0) < 40);
        }

        // Review Status Dropdown Filter
        const rStat = statusSelect.value;
        if (rStat !== 'ALL') {
            filtered = filtered.filter(t => {
                const s = t.review_status || t.state || 'PENDING_TRIAGE';
                if (rStat === 'PENDING_TRIAGE') return s === 'PENDING_TRIAGE' || s === 'Pending';
                if (rStat === 'ASSIGNED_TO_JUNIOR') return s === 'ASSIGNED_TO_JUNIOR';
                if (rStat === 'UNDER_REVIEW') return s === 'UNDER_REVIEW' || s === 'Under Review';
                if (rStat === 'ESCALATED_TO_SENIOR') return s === 'ESCALATED_TO_SENIOR' || s === 'Escalated';
                if (rStat === 'APPROVED') return s === 'APPROVED' || s === 'Approved';
                if (rStat === 'CONFIRMED_FRAUD') return s === 'CONFIRMED_FRAUD' || s === 'Confirmed Fraud';
                if (rStat === 'COMPLETED') return ['COMPLETED', 'APPROVED', 'Approved', 'CONFIRMED_FRAUD', 'Confirmed Fraud'].includes(s);
                return s === rStat;
            });
        }

        // Date Dropdown Filter
        const dtRange = dateSelect.value;
        const now = new Date();
        if (dtRange === 'TODAY') {
            filtered = filtered.filter(t => isSameDay(parseDate(t.created_at || t.timestamp || t.transaction_time), now));
        } else if (dtRange === 'YESTERDAY') {
            const yesterday = new Date();
            yesterday.setDate(now.getDate() - 1);
            filtered = filtered.filter(t => isSameDay(parseDate(t.created_at || t.timestamp || t.transaction_time), yesterday));
        } else if (dtRange === 'LAST_7_DAYS') {
            const boundary = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            filtered = filtered.filter(t => parseDate(t.created_at || t.timestamp || t.transaction_time) >= boundary);
        } else if (dtRange === 'LAST_30_DAYS') {
            const boundary = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            filtered = filtered.filter(t => parseDate(t.created_at || t.timestamp || t.transaction_time) >= boundary);
        } else if (dtRange === 'CUSTOM') {
            const startVal = startDateInput.value;
            const endVal = endDateInput.value;
            if (startVal) {
                const sDate = new Date(startVal + 'T00:00:00');
                filtered = filtered.filter(t => parseDate(t.created_at || t.timestamp || t.transaction_time) >= sDate);
            }
            if (endVal) {
                const eDate = new Date(endVal + 'T23:59:59');
                filtered = filtered.filter(t => parseDate(t.created_at || t.timestamp || t.transaction_time) <= eDate);
            }
        }



        // Default Sort (Purely chronological, newest first)
        filtered.sort((a, b) => {
            const dateA = parseDate(a.created_at || a.timestamp || a.transaction_time || 0);
            const dateB = parseDate(b.created_at || b.timestamp || b.transaction_time || 0);
            return dateB - dateA;
        });

        renderRows(filtered);
    }

    function renderRows(txns) {
        const tbody = document.getElementById('fm-alltxns-tbody');
        const paginationDiv = document.getElementById('fm-alltxns-pagination');
        if (!tbody || !paginationDiv) return;
        
        if (txns.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem; color: var(--text-muted);">No transactions match the selected filters.</td></tr>`;
            paginationDiv.innerHTML = '';
            return;
        }

        // Pagination logic
        const totalItems = txns.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        if (currentPage > totalPages) currentPage = totalPages;
        const startIdx = (currentPage - 1) * pageSize;
        const pageData = txns.slice(startIdx, startIdx + pageSize);

        let html = '';
        pageData.forEach(t => {
            const score = Number(t.risk_score || 0);
            
            let riskLevel = 'LOW';
            let riskClass = 'low';
            let rowStyle = 'border-left: 4px solid var(--severity-low); background-color: rgba(16, 185, 129, 0.02);';
            
            if (score >= 70) {
                riskLevel = 'HIGH';
                riskClass = 'high';
                rowStyle = 'border-left: 4px solid var(--severity-high); background-color: rgba(239, 68, 68, 0.02);';
            } else if (score >= 40) {
                riskLevel = 'MEDIUM';
                riskClass = 'medium';
                rowStyle = 'border-left: 4px solid var(--severity-medium); background-color: rgba(245, 158, 11, 0.02);';
            }

            const revStatus = t.review_status || t.state || 'COMPLETED';
            let statusBadgeColor = 'background: var(--bg-tertiary); color: var(--text-secondary);';
            if (revStatus === 'PENDING_TRIAGE') {
                statusBadgeColor = 'background: #FEF3C7; color: #D97706;';
            } else if (revStatus === 'ASSIGNED_TO_JUNIOR') {
                statusBadgeColor = 'background: #DBEAFE; color: #2563EB;';
            } else if (revStatus === 'UNDER_REVIEW' || revStatus === 'Under Review') {
                statusBadgeColor = 'background: #F3E8FF; color: #7C3AED;';
            } else if (revStatus === 'ESCALATED_TO_SENIOR' || revStatus === 'Escalated') {
                statusBadgeColor = 'background: #FEE2E2; color: #EF4444;';
            } else if (['COMPLETED', 'APPROVED', 'Approved'].includes(revStatus)) {
                statusBadgeColor = 'background: #D1FAE5; color: #10B981;';
            } else if (['CONFIRMED_FRAUD', 'Confirmed Fraud'].includes(revStatus)) {
                statusBadgeColor = 'background: #7F1D1D; color: #FEE2E2;';
            }

            const src = t.transaction_source || 'DATASET';
            const symbol = src === 'CUSTOMER_PORTAL' ? '₹' : '$';
            const amountFormatted = symbol + parseFloat(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const formattedTime = t.created_at || t.timestamp || t.transaction_time || 'Unknown';
            const primaryFlag = t.primary_flag || 'Suspicious Transaction Patterns';
            const tid = t.transaction_id || t.id;

            html += `
                <tr style="${rowStyle}">
                    <td class="font-data" style="padding-left: 1.5rem; font-size: var(--text-xs);">${formattedTime}</td>
                    <td>${t.customer_name}</td>
                    <td>${t.beneficiary_name || 'Unknown'}</td>
                    <td class="font-data" style="font-weight: 600;">${amountFormatted}</td>
                    <td>
                        <span class="badge ${riskClass}" style="font-weight: 600;">${riskLevel} (${score})</span>
                    </td>
                    <td style="font-size: var(--text-xs); font-weight: 500;">${primaryFlag}</td>
                    <td>
                        <span class="badge" style="font-weight: 600; ${statusBadgeColor}">${revStatus}</span>
                    </td>
                    <td style="text-align: right; padding-right: 1.5rem; white-space: nowrap; display: flex; justify-content: flex-end; align-items: center; border-bottom: none;">
                        <button onclick="openDetailsModal(\'${tid}\')" class="btn btn-outline" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px;"><i class="fas fa-list"></i> Details</button>
                        <button onclick="openExplainModal(\'${tid}\')" class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px; margin-left: 0.5rem;"><i class="fas fa-brain"></i> Explain</button>
                        
                    </td>
                </tr>
            `;
        });
        tbody.innerHTML = html;

        // Render pagination controls
        if (totalPages > 1) {
            paginationDiv.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 1rem; border-top: 1px solid var(--border-primary); background: var(--bg-secondary); border-radius: 0 0 var(--radius-lg) var(--radius-lg);">
                    <span style="color: var(--text-muted); font-size: var(--text-sm);">Showing ${startIdx + 1} to ${Math.min(startIdx + pageSize, totalItems)} of ${totalItems} transactions</span>
                    <div style="display: flex; gap: 0.5rem; align-items: center;">
                        <button onclick="window.currentAllTxnsPage = ${currentPage - 1}; renderAllTxnsPagination();" ${currentPage === 1 ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} class="btn btn-outline" style="padding: 0.4rem 0.8rem; font-size: var(--text-sm);">
                            <i class="fas fa-chevron-left"></i> Previous
                        </button>
                        <span style="font-size: var(--text-sm); font-weight: 500; color: var(--text-primary);">Page ${currentPage} of ${totalPages}</span>
                        <button onclick="window.currentAllTxnsPage = ${currentPage + 1}; renderAllTxnsPagination();" ${currentPage === totalPages ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} class="btn btn-outline" style="padding: 0.4rem 0.8rem; font-size: var(--text-sm);">
                            Next <i class="fas fa-chevron-right"></i>
                        </button>
                    </div>
                </div>
            `;
        } else {
            paginationDiv.innerHTML = '';
        }
    }

    window.currentAllTxnsPage = currentPage;
    window.renderAllTxnsPagination = function() {
        currentPage = window.currentAllTxnsPage;
        runFiltersAndSort();
    };

    // Load data from backend
    fetch('/api/transactions')
    .then(r => r.json())
    .then(data => {
        allTransactions = data;
        
        // Apply default filters
        dateSelect.value = 'ALL';
        
        runFiltersAndSort();
    }).catch(err => {
        console.error("Error loading transactions:", err);
        const errTbody = document.getElementById('fm-alltxns-tbody');
        if (errTbody) {
            errTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem; color: var(--severity-high);">Error loading data from server.</td></tr>`;
        }
    });
}
function renderManagerHighRiskTxnsView(container) {
    const filter = window.currentHighRiskTimeFilter || 'ALL';
    
    container.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
            <h1 class="font-display">High Risk Active Queue</h1>
            <div style="display: flex; align-items: center; justify-content: flex-start; gap: 0.75rem;">
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentHighRiskTimeFilter = 'ALL'; renderManagerHighRiskTxnsView(document.getElementById('main-content'));" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'ALL' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}">All Time</button>
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentHighRiskTimeFilter = 'TODAY'; renderManagerHighRiskTxnsView(document.getElementById('main-content'));" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'TODAY' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}">Today</button>
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentHighRiskTimeFilter = 'LAST_7_DAYS'; renderManagerHighRiskTxnsView(document.getElementById('main-content'));" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'LAST_7_DAYS' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}">Last 7 Days</button>
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentHighRiskTimeFilter = 'LAST_30_DAYS'; renderManagerHighRiskTxnsView(document.getElementById('main-content'));" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'LAST_30_DAYS' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}">Last 30 Days</button>
            </div>
        </div>
        
        <div class="surface" style="padding: 0; overflow: hidden; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); margin-bottom: 2rem; background: var(--bg-primary);">
            <div style="overflow-x: auto; width: 100%; max-width: 100%;">
                <table class="data-table" style="width: 100%; border-collapse: collapse; border: none; margin: 0; min-width: 900px;">
                    <thead>
                        <tr style="border-bottom: 1px solid var(--border-primary); background: var(--bg-secondary);">
                            <th style="padding-left: 1rem; text-align: left; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 130px;">Created At</th>
                            <th style="text-align: left; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 140px;">Sender</th>
                            <th style="text-align: left; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 140px;">Beneficiary</th>
                            <th style="text-align: left; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 100px;">Amount</th>
                            <th style="text-align: left; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 100px;">Risk Score</th>
                            <th style="text-align: left; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 120px;">Assigned To</th>
                            <th style="text-align: left; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 110px;">Status</th>
                            <th style="text-align: right; padding-right: 1rem; padding-top: 0.75rem; padding-bottom: 0.75rem; min-width: 130px;">Actions</th>
                        </tr>
                    </thead>
                    <tbody id="fm-highrisk-txns-tbody">
                        <tr><td colspan="8" style="text-align:center; padding: 2rem;"><i class="fas fa-spinner fa-spin"></i> Loading active queue...</td></tr>
                    </tbody>
                </table>
            </div>
            <div id="fm-highrisk-pagination"></div>
        </div>
    `;

    fetch('/api/transactions/queue?role=junior_analyst')
    .then(r => {
        if (!r.ok) {
            throw new Error(`HTTP error! status: ${r.status}`);
        }
        return r.json();
    })
    .then(data => {
        console.log('High risk queue data:', data);
        let displayData = data.data || [];
        
        // Filter for high risk transactions
        displayData = displayData.filter(t => (Number(t.score || t.risk_score || 0) >= 70 || Number(t.is_fraud || 0) === 1));

        // Apply Time Filter
        const timeFilter = window.currentHighRiskTimeFilter || 'ALL';
        if (timeFilter !== 'ALL') {
            const now = new Date();
            displayData = displayData.filter(t => {
                const createdStr = String(t.created_at || t.timestamp || t.transaction_time || '').trim();
                let createdDate = new Date(0);
                if (createdStr) {
                    const matchDMY = createdStr.match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(\d{2}):(\d{2}))?/);
                    if (matchDMY) {
                        const day = parseInt(matchDMY[1], 10);
                        const month = parseInt(matchDMY[2], 10) - 1;
                        const year = parseInt(matchDMY[3], 10);
                        createdDate = new Date(year, month, day);
                    } else {
                        createdDate = new Date(createdStr);
                    }
                }
                if (isNaN(createdDate.getTime())) return false;
                
                const diffTime = Math.abs(now - createdDate);
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                
                if (timeFilter === 'TODAY' && diffDays <= 1) return true;
                if (timeFilter === 'LAST_7_DAYS' && diffDays <= 7) return true;
                if (timeFilter === 'LAST_30_DAYS' && diffDays <= 30) return true;
                return false;
            });
        }

        let html = '';
        if (displayData.length > 0) {
            // Sort by score desc, then created_at desc
            const sorted = [...displayData];
            sorted.sort((a, b) => {
                const scoreA = Number(a.score || a.risk_score || 0);
                const scoreB = Number(b.score || b.risk_score || 0);
                if (scoreB !== scoreA) {
                    return scoreB - scoreA;
                }
                const dateA = new Date(a.created_at || 0);
                const dateB = new Date(b.created_at || 0);
                return dateB - dateA;
            });

            // Pagination logic
            const pageSize = 10;
            const totalItems = sorted.length;
            const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
            window.currentHighRiskPage = window.currentHighRiskPage || 1;
            if (window.currentHighRiskPage > totalPages) window.currentHighRiskPage = totalPages;
            const startIdx = (window.currentHighRiskPage - 1) * pageSize;
            const pageData = sorted.slice(startIdx, startIdx + pageSize);

            pageData.forEach(t => {
                const score = Number(t.score || t.risk_score || 0);
                let riskLevel = 'LOW';
                let riskClass = 'low';
                let rowStyle = 'border-left: 4px solid var(--severity-low); background-color: rgba(16, 185, 129, 0.02);';
                
                if (score >= 70) {
                    riskLevel = 'HIGH';
                    riskClass = 'high';
                    rowStyle = 'border-left: 4px solid var(--severity-high); background-color: rgba(239, 68, 68, 0.02);';
                } else if (score >= 40) {
                    riskLevel = 'MEDIUM';
                    riskClass = 'medium';
                    rowStyle = 'border-left: 4px solid var(--severity-medium); background-color: rgba(245, 158, 11, 0.02);';
                }

                const revStatus = t.state || 'PENDING_TRIAGE';
                let statusBadgeColor = 'background: var(--bg-tertiary); color: var(--text-secondary);';
                if (revStatus === 'PENDING_TRIAGE') {
                    statusBadgeColor = 'background: #FEF3C7; color: #D97706;';
                } else if (revStatus === 'ASSIGNED_TO_JUNIOR') {
                    statusBadgeColor = 'background: #DBEAFE; color: #2563EB;';
                } else if (revStatus === 'UNDER_REVIEW' || revStatus === 'Under Review') {
                    statusBadgeColor = 'background: #F3E8FF; color: #7C3AED;';
                } else if (revStatus === 'ESCALATED_TO_SENIOR' || revStatus === 'Escalated') {
                    statusBadgeColor = 'background: #FEE2E2; color: #EF4444;';
                } else if (['COMPLETED', 'APPROVED', 'Approved'].includes(revStatus)) {
                    statusBadgeColor = 'background: #D1FAE5; color: #10B981;';
                } else if (['CONFIRMED_FRAUD', 'Confirmed Fraud'].includes(revStatus)) {
                    statusBadgeColor = 'background: #7F1D1D; color: #FEE2E2;';
                }

                const tid = t.transaction_id || t.id || '';
                const src = t.transaction_source || (tid.startsWith('TXN-') && tid.endsWith('-M') ? 'CUSTOMER_PORTAL' : 'DATASET');
                const symbol = src === 'CUSTOMER_PORTAL' ? '₹' : '$';
                const amountFormatted = symbol + parseFloat(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                const formattedTime = t.created_at || 'Unknown';
                const primaryFlag = t.primary_flag || 'Suspicious Transaction Patterns';

                html += `
                    <tr style="${rowStyle}">
                        <td class="font-data" style="padding-left: 1.5rem; font-size: var(--text-xs);">${formattedTime}</td>
                        <td>${t.customer_name}</td>
                        <td>${t.beneficiary_name || 'Unknown'}</td>
                        <td class="font-data" style="font-weight: 600;">${amountFormatted}</td>
                        <td>
                            <span class="badge ${riskClass}" style="font-weight: 600;">${riskLevel} (${score})</span>
                        </td>
                        <td style="font-size: var(--text-xs); font-weight: 500;">${primaryFlag}</td>
                        <td>
                            <span class="badge" style="font-weight: 600; ${statusBadgeColor}">${revStatus}</span>
                        </td>
                        <td style="text-align: right; padding-right: 1rem; white-space: nowrap;">
                            <button onclick="openDetailsModal(\'${tid}\')" class="btn btn-outline" style="padding: 4px 8px; font-size: 11px; border-radius: 4px;"><i class="fas fa-list"></i> Details</button>
                            <button onclick="openExplainModal(\'${tid}\')" class="btn btn-primary" style="padding: 4px 8px; font-size: 11px; border-radius: 4px; margin-left: 4px;"><i class="fas fa-brain"></i> Explain</button>
                        </td>
                    </tr>
                `;
            });
            
            // Render pagination controls (inside the if block where totalPages is defined)
            const paginationDiv = document.getElementById('fm-highrisk-pagination');
            const currentPageNum = window.currentHighRiskPage;
            const totalPagesNum = totalPages;
            const startIdxNum = startIdx;
            const pageSizeNum = pageSize;
            const totalItemsNum = totalItems;
            
            if (totalPagesNum > 1) {
                if (paginationDiv) {
                    paginationDiv.innerHTML = `
                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 1rem; border-top: 1px solid var(--border-primary); background: var(--bg-secondary); border-radius: 0 0 var(--radius-lg) var(--radius-lg);">
                            <span style="color: var(--text-muted); font-size: var(--text-sm);">Showing ${startIdxNum + 1} to ${Math.min(startIdxNum + pageSizeNum, totalItemsNum)} of ${totalItemsNum} transactions</span>
                            <div style="display: flex; gap: 0.5rem; align-items: center;">
                                <button id="fm-highrisk-prev-btn" class="btn btn-outline" style="padding: 0.4rem 0.8rem; font-size: var(--text-sm);">
                                    <i class="fas fa-chevron-left"></i> Previous
                                </button>
                                <span style="font-size: var(--text-sm); font-weight: 500; color: var(--text-primary);">Page ${currentPageNum} of ${totalPagesNum}</span>
                                <button id="fm-highrisk-next-btn" class="btn btn-outline" style="padding: 0.4rem 0.8rem; font-size: var(--text-sm);">
                                    Next <i class="fas fa-chevron-right"></i>
                                </button>
                            </div>
                        </div>
                    `;
                    
                    // Add event listeners for pagination buttons
                    const prevBtn = document.getElementById('fm-highrisk-prev-btn');
                    const nextBtn = document.getElementById('fm-highrisk-next-btn');
                    
                    if (prevBtn) {
                        prevBtn.disabled = currentPageNum === 1;
                        if (currentPageNum === 1) {
                            prevBtn.style.opacity = '0.5';
                            prevBtn.style.cursor = 'not-allowed';
                        }
                        prevBtn.onclick = () => {
                            window.currentHighRiskPage = currentPageNum - 1;
                            renderManagerHighRiskTxnsView(document.getElementById('main-content'));
                        };
                    }
                    
                    if (nextBtn) {
                        nextBtn.disabled = currentPageNum === totalPagesNum;
                        if (currentPageNum === totalPagesNum) {
                            nextBtn.style.opacity = '0.5';
                            nextBtn.style.cursor = 'not-allowed';
                        }
                        nextBtn.onclick = () => {
                            window.currentHighRiskPage = currentPageNum + 1;
                            renderManagerHighRiskTxnsView(document.getElementById('main-content'));
                        };
                    }
                }
            } else {
                if (paginationDiv) paginationDiv.innerHTML = '';
            }
        } else {
            html = `<tr><td colspan="8" style="padding: 2rem; text-align: center; color: var(--text-muted);">No active high risk transactions found.</td></tr>`;
            const paginationDiv = document.getElementById('fm-highrisk-pagination');
            if (paginationDiv) paginationDiv.innerHTML = '';
        }
        const tbody = document.getElementById('fm-highrisk-txns-tbody');
        if (tbody) tbody.innerHTML = html;
    }).catch(err => {
        console.error("Error loading active high risk queue:", err);
        const tbody = document.getElementById('fm-highrisk-txns-tbody');
        if (tbody) tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem; color: var(--severity-high);">Error loading data from server: ${err.message}</td></tr>`;
        const paginationDiv = document.getElementById('fm-highrisk-pagination');
        if (paginationDiv) paginationDiv.innerHTML = '';
    });
}
function renderStatisticalDashboardView(container) {
    container.innerHTML = `
        <iframe src="/fraud_signal_dashboard.html" style="width: 100%; height: calc(100vh - 64px); border: none; background: transparent;"></iframe>
    `;
}

function renderManagerAnalystsView(container) {
    container.innerHTML = `
        <h1 class="font-display" style="margin-bottom: 2rem;">Analysts & Staff</h1>
        <div id="analysts-loading" style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading analyst stats...</p></div>
        <div class="surface" style="padding: 0; display: none;" id="analysts-table-container">
            <table class="data-table">
                <thead><tr><th>Name</th><th>Role</th><th>Assigned Tasks</th><th>Assigned Disputes</th><th>Avg Processing Time</th></tr></thead>
                <tbody id="analysts-tbody">
                </tbody>
            </table>
        </div>
    `;

    const juniorName = "Junior Analyst";

    Promise.all([
        fetch('/api/transactions').then(r => r.json()),
        fetch('/api/disputes/queue').then(r => r.json())
    ]).then(([txns, dispRes]) => {
        const assignedTxns = (txns || []).filter(t => t.assigned_to === juniorName || t.state === 'ASSIGNED_TO_JUNIOR');
        const assignedDisputes = (dispRes.data || []).filter(d => d.assigned_to === juniorName);
        
        const loading = document.getElementById('analysts-loading');
        if (loading) loading.style.display = 'none';
        const tableContainer = document.getElementById('analysts-table-container');
        if (tableContainer) tableContainer.style.display = 'block';
        
        const tbody = document.getElementById('analysts-tbody');
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td>${juniorName}</td>
                    <td><span class="badge" style="background: rgba(37, 99, 235, 0.1); color: var(--accent);">Junior Analyst</span></td>
                    <td><strong>${assignedTxns.length}</strong> tasks</td>
                    <td><strong>${assignedDisputes.length}</strong> disputes</td>
                    <td><span style="color: var(--text-muted);">18 mins (demo)</span></td>
                </tr>
            `;
        }
    }).catch(e => {
        const loading = document.getElementById('analysts-loading');
        if (loading) loading.innerHTML = `<p style="color: var(--severity-high);">Error loading analyst stats: ${e.message}</p>`;
    });
}

// ==========================================
// 6. VIEWS: JUNIOR / SENIOR ANALYST
// ==========================================
async function fetchAndRenderQueue(container, role, title, skipLoading = false) {
    if (!skipLoading) {
        container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading queue...</p></div>`;
    }
    
    if (!skipLoading && queuePollInterval) {
        clearInterval(queuePollInterval);
    }

    try {
        let url = `/api/transactions/queue?role=${role}`;
        if (role === 'junior_analyst') {
            if (currentUserProfile && currentUserProfile.role === 'fraud_manager') {
                url += `&assignment_type=all`;
            } else {
                url += `&assignment_type=${currentAssignmentTab}`;
            }
            if (currentUserProfile && currentUserProfile.full_name) {
                url += `&analyst_name=${encodeURIComponent(currentUserProfile.full_name)}`;
            }
        } else if (role === 'senior_analyst' && currentUserProfile && currentUserProfile.full_name) {
            url += `&analyst_name=${encodeURIComponent(currentUserProfile.full_name)}`;
        } else if (role === 'fraud_manager') {
            // Add assignment_type for fraud manager to see high risk transactions
            const filter = window.currentManagerQueueFilter || 'all';
            url += `&assignment_type=${filter}`;
        }
        const res = await fetch(url);
        const data = await res.json();
        
        let displayData = data.data || [];
        if (currentUserProfile && currentUserProfile.role === 'fraud_manager' && window.currentManagerQueueFilter) {
            if (window.currentManagerQueueFilter === 'unassigned') {
                displayData = displayData.filter(c => c.is_unassigned && (c.review_status === 'PENDING_TRIAGE' || c.review_status === 'Pending'));
            } else if (window.currentManagerQueueFilter === 'under_review') {
                // Show any transaction that is assigned (not unassigned), excluding senior confirmed and other closed states
                displayData = displayData.filter(c => !c.is_unassigned && !['CONFIRMED_FRAUD', 'Confirmed Fraud', 'APPROVED_FOR_BANK_OPS', 'RESOLVED', 'Resolved'].includes(c.review_status));
            } else if (window.currentManagerQueueFilter === 'senior_confirmed') {
                displayData = displayData.filter(c => ['CONFIRMED_FRAUD', 'Confirmed Fraud'].includes(c.review_status));
            } else if (window.currentManagerQueueFilter === 'closed') {
                displayData = displayData.filter(c => ['APPROVED', 'CONFIRMED_FRAUD', 'COMPLETED', 'Approved', 'Confirmed Fraud', 'APPROVED_FOR_BANK_OPS', 'RESOLVED', 'Resolved', 'ACCOUNT_FROZEN', 'SAR_FILED'].includes(c.review_status));
            }
        }
        
        // Sort Fraud Manager Assigned Tasks: CUSTOMER_PORTAL first, then by latest time
        if (currentUserProfile && currentUserProfile.role === 'fraud_manager' && title === 'Assigned tasks') {
            displayData.sort((a, b) => {
                const aCust = a.transaction_source === 'CUSTOMER_PORTAL' ? 1 : 0;
                const bCust = b.transaction_source === 'CUSTOMER_PORTAL' ? 1 : 0;
                if (bCust !== aCust) return bCust - aCust;
                const dateA = new Date(a.created_at && a.created_at !== 'Unknown' ? a.created_at : (a.transaction_time || 0));
                const dateB = new Date(b.created_at && b.created_at !== 'Unknown' ? b.created_at : (b.transaction_time || 0));
                return dateB - dateA;
            });
        }
        
        const pageSize = 10;
        const totalItems = displayData.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        window.currentQueuePage = window.currentQueuePage || 1;
        if (window.currentQueuePage > totalPages) window.currentQueuePage = totalPages;
        const startIdx = (window.currentQueuePage - 1) * pageSize;
        const pageData = displayData.slice(startIdx, startIdx + pageSize);

        let rowsHtml = '';
        if (pageData && pageData.length > 0) {
            rowsHtml = pageData.map(c => {
                let actionBtn = '';
                if (currentUserProfile && currentUserProfile.role === 'junior_analyst') {
                    if (currentAssignmentTab === 'global' && c.is_unassigned) {
                        actionBtn = `<td style="text-align: right; padding-right: 1rem; white-space: nowrap;"><button class="btn btn-primary" style="font-size: 11px; padding: 4px 8px;" onclick="claimTransaction('${c.id}')">Claim</button></td>`;
                    } else {
                        actionBtn = `<td style="text-align: right; padding-right: 1rem; white-space: nowrap;"><button class="btn btn-outline" style="font-size: 11px; padding: 4px 8px;" onclick="investigateRealCase('${c.id}', ${c.amount}, '${c.state}', ${c.score}, '${c.severity}')">Investigate</button></td>`;
                    }
                } else if (currentUserProfile && currentUserProfile.role === 'senior_analyst') {
                    if (title === 'Completed Reviews') {
                        actionBtn = `<td style="text-align: right; padding-right: 1rem; white-space: nowrap;"><button class="btn btn-outline" style="font-size: 11px; padding: 4px 8px;" onclick="investigateRealCase('${c.id}', ${c.amount}, '${c.state}', ${c.score}, '${c.severity}', 'sa_history')">View</button></td>`;
                    } else {
                        actionBtn = `<td style="text-align: right; padding-right: 1rem; white-space: nowrap;"><button class="btn btn-outline" style="font-size: 11px; padding: 4px 8px;" onclick="investigateRealCase('${c.id}', ${c.amount}, '${c.state}', ${c.score}, '${c.severity}')">Investigate</button></td>`;
                    }
                } else if (currentUserProfile && currentUserProfile.role === 'fraud_manager') {
                    actionBtn = `<td style="text-align: right; padding-right: 1rem; white-space: nowrap;"><button class="btn btn-outline" style="font-size: 11px; padding: 4px 8px;" onclick="openDetailsModal('${c.id}')">View</button></td>`;
                }
                
                let assignedLabel = c.assigned_to ? c.assigned_to : '<span class="text-muted">Unassigned</span>';
                if (c.assigned_to === 'Not Reviewed' || c.assigned_to === '') assignedLabel = '<span class="text-muted">Unassigned</span>';
                
                let sourceTag = '';
                if (c.transaction_source === 'CUSTOMER_PORTAL') {
                    sourceTag = `<span style="margin-left:6px; font-size:10px; background:rgba(37,99,235,0.12); color:var(--accent); border-radius:4px; padding:2px 6px; font-weight:600;">CUSTOMER</span>`;
                }

                // Format the time
                let timeDisplay = '—';
                const tsRaw = c.created_at || c.transaction_time || '';
                if (tsRaw) {
                    try {
                        const d = new Date(tsRaw);
                        if (!isNaN(d)) {
                            timeDisplay = d.toLocaleString('en-IN', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit', hour12:true });
                        }
                    } catch(e) { timeDisplay = tsRaw.slice(0,16); }
                }

                return `
                <tr style="${c.transaction_source === 'CUSTOMER_PORTAL' ? 'background:rgba(37,99,235,0.04); border-left:3px solid var(--accent);' : ''}">
                    <td class="font-data">${c.id}${sourceTag}</td>
                    <td>${c.customer_name}</td>
                    <td class="font-data">$${parseFloat(c.amount).toFixed(2)}</td>
                    <td><span class="badge ${c.severity.toLowerCase()}">${c.score}</span></td>
                    ${title === 'Completed Reviews' ? '' : `<td>${StatusBadge(c.state)}</td>`}
                    ${title === 'Completed Reviews' ? '' : `<td>${assignedLabel}</td>`}
                    <td style="font-size:var(--text-xs); color:var(--text-muted);">${timeDisplay}</td>
                    ${actionBtn}
                </tr>
            `}).join('');
        } else {
            rowsHtml = `<tr><td colspan="7" style="padding: 2rem; text-align: center; color: var(--text-muted);">No cases in this queue. You're all caught up!</td></tr>`;
        }
        
        let actionHdr = '<th style="text-align: right; padding-right: 1rem; min-width: 100px;">Actions</th>';
        
        let tabsHtml = '';
        if (role === 'junior_analyst' && currentUserProfile && currentUserProfile.role === 'junior_analyst') {
            tabsHtml = `
            <div style="margin-bottom: 1.5rem; display: flex; gap: 1.5rem; border-bottom: 1px solid var(--border-primary);">
                <div onclick="switchAssignmentTab('global', '${role}')" style="padding: 0.5rem 1rem; cursor: pointer; border-bottom: 2px solid ${currentAssignmentTab === 'global' ? 'var(--accent)' : 'transparent'}; color: ${currentAssignmentTab === 'global' ? 'var(--accent)' : 'var(--text-muted)'}; font-weight: ${currentAssignmentTab === 'global' ? '600' : '400'}; transition: all 0.2s;"><i class="fas fa-globe"></i> Global Pool (Unassigned)</div>
                <div onclick="switchAssignmentTab('mine', '${role}')" style="padding: 0.5rem 1rem; cursor: pointer; border-bottom: 2px solid ${currentAssignmentTab === 'mine' ? 'var(--accent)' : 'transparent'}; color: ${currentAssignmentTab === 'mine' ? 'var(--accent)' : 'var(--text-muted)'}; font-weight: ${currentAssignmentTab === 'mine' ? '600' : '400'}; transition: all 0.2s;"><i class="fas fa-user-check"></i> My Assigned Cases</div>
                <div onclick="switchAssignmentTab('history', '${role}')" style="padding: 0.5rem 1rem; cursor: pointer; border-bottom: 2px solid ${currentAssignmentTab === 'history' ? 'var(--accent)' : 'transparent'}; color: ${currentAssignmentTab === 'history' ? 'var(--accent)' : 'var(--text-muted)'}; font-weight: ${currentAssignmentTab === 'history' ? '600' : '400'}; transition: all 0.2s;"><i class="fas fa-history"></i> Escalation History</div>
            </div>
            `;
        } else if (currentUserProfile && currentUserProfile.role === 'fraud_manager' && title === 'Assigned tasks') {
            const filter = window.currentManagerQueueFilter || 'all';
            const activeStyle = `background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);`;
            const inactiveStyle = `background: white; color: var(--text-secondary); border-color: var(--border-primary);`;
            const baseBtnStyle = `padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem;`;
            
            tabsHtml = `
            <div style="margin-bottom: 1.5rem; display: flex; align-items: center; justify-content: flex-start; gap: 0.75rem;">
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentManagerQueueFilter = 'all'; fetchAndRenderQueue(document.getElementById('main-content'), '${role}', '${title}', false);" style="${baseBtnStyle} ${filter === 'all' ? activeStyle : inactiveStyle}">
                    <i class="fas fa-layer-group"></i> All Tasks
                </button>
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentManagerQueueFilter = 'unassigned'; fetchAndRenderQueue(document.getElementById('main-content'), '${role}', '${title}', false);" style="${baseBtnStyle} ${filter === 'unassigned' ? activeStyle : inactiveStyle}">
                    <i class="fas fa-inbox"></i> Pending Triage
                </button>
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentManagerQueueFilter = 'under_review'; fetchAndRenderQueue(document.getElementById('main-content'), '${role}', '${title}', false);" style="${baseBtnStyle} ${filter === 'under_review' ? activeStyle : inactiveStyle}">
                    <i class="fas fa-search"></i> Claimed / Under Review
                </button>
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentManagerQueueFilter = 'senior_confirmed'; fetchAndRenderQueue(document.getElementById('main-content'), '${role}', '${title}', false);" style="${baseBtnStyle} ${filter === 'senior_confirmed' ? activeStyle : inactiveStyle}">
                    <i class="fas fa-user-shield"></i> Senior Confirmed Cases
                </button>
                <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentManagerQueueFilter = 'closed'; fetchAndRenderQueue(document.getElementById('main-content'), '${role}', '${title}', false);" style="${baseBtnStyle} ${filter === 'closed' ? activeStyle : inactiveStyle}">
                    <i class="fas fa-check-circle"></i> Closed
                </button>
            </div>
            `;
        }
        
        container.innerHTML = `
            <h1 class="font-display" style="margin-bottom: 2rem;">${title}</h1>
            ${tabsHtml}
            <div class="surface" style="padding: 0; overflow-x: auto;">
                <table class="data-table" style="min-width: 900px;">
                    <thead>
                        <tr>
                            <th style="min-width: 130px;">Transaction ID</th>
                            <th style="min-width: 140px;">Customer</th>
                            <th style="min-width: 100px;">Amount</th>
                            <th style="min-width: 70px;">Score</th>
                            ${title === 'Completed Reviews' ? '' : '<th style="min-width: 110px;">State</th>'}
                            ${title === 'Completed Reviews' ? '' : '<th style="min-width: 110px;">Assigned To</th>'}
                            <th style="min-width: 130px;">Time</th>
                            ${actionHdr}
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
            ${totalItems > 0 ? `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 1rem; border-top: 1px solid var(--border-primary); background: var(--bg-secondary); border-radius: 0 0 var(--radius-lg) var(--radius-lg);">
                <span style="color: var(--text-muted); font-size: var(--text-sm);">Showing ${startIdx + 1} to ${Math.min(startIdx + pageSize, totalItems)} of ${totalItems} cases</span>
                <div style="display: flex; gap: 0.5rem; align-items: center;">
                    <button onclick="window.currentQueuePage = Math.max(1, window.currentQueuePage - 1); fetchAndRenderQueue(document.getElementById('main-content'), '${role}', '${title}', true);" style="padding: 0.4rem 0.8rem; border: 1px solid var(--border-primary); background: white; border-radius: 4px; cursor: pointer; color: var(--text-primary); font-size: var(--text-sm); opacity: ${window.currentQueuePage === 1 ? '0.5' : '1'}; pointer-events: ${window.currentQueuePage === 1 ? 'none' : 'auto'};">Previous</button>
                    <span style="font-size: var(--text-sm); font-weight: 500; color: var(--text-primary);">Page ${window.currentQueuePage} of ${totalPages}</span>
                    <button onclick="window.currentQueuePage = Math.min(${totalPages}, window.currentQueuePage + 1); fetchAndRenderQueue(document.getElementById('main-content'), '${role}', '${title}', true);" style="padding: 0.4rem 0.8rem; border: 1px solid var(--border-primary); background: white; border-radius: 4px; cursor: pointer; color: var(--text-primary); font-size: var(--text-sm); opacity: ${window.currentQueuePage === totalPages ? '0.5' : '1'}; pointer-events: ${window.currentQueuePage === totalPages ? 'none' : 'auto'};">Next</button>
                </div>
            </div>` : ''}
        `;
        
        if (!skipLoading) {
            queuePollInterval = setInterval(() => {
                if (document.getElementById('main-content').innerHTML.includes(title)) {
                    fetchAndRenderQueue(container, role, title, true);
                } else {
                    clearInterval(queuePollInterval);
                }
            }, 5000);
        }
    } catch (e) {
        if (!skipLoading) {
            container.innerHTML = `<div style="color: var(--severity-high);">Error: ${e.message}</div>`;
        }
    }
}

window.investigateRealCase = function(id, amount, state, score, severity, sourceView = null) {
    window.currentInvestigatingCase = { id, amount, state, score, severity };
    if(currentUserProfile.role === 'senior_analyst' || currentUserProfile.role === 'fraud_manager') {
        // Render special view for senior/manager
        let backView = currentUserProfile.role === 'fraud_manager' ? 'fm_assigned' : 'sa_escalated';
        if (sourceView) backView = sourceView;
        navigate(backView);
        renderSeniorEscalationDetail(document.getElementById('main-content'), id, backView);
    } else {
        navigate('ja_workspace');
    }
};

function renderJuniorDashboard(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading Dashboard...</p></div>`;
    
    Promise.all([
        fetch('/api/transactions').then(r => r.json()),
        fetch('/api/disputes/queue').then(r => r.json())
    ]).then(([txns, dispRes]) => {
        const username = currentUserProfile.full_name || 'Junior Analyst';
        
        // Data processing
        const assignedTxns = (txns || []).filter(t => t.assigned_to === username || t.state === 'ASSIGNED_TO_JUNIOR');
        const assignedDisputes = (dispRes.data || []).filter(d => d.assigned_to === username);
        
        const tasksUnderReview = assignedTxns.filter(t => t.state === 'UNDER_REVIEW' || t.review_status === 'Under Review');
        const dispUnderReview = assignedDisputes.filter(d => d.status === 'Under Review');
        const totalUnderReview = tasksUnderReview.length + dispUnderReview.length;
        
        const tasksCompleted = assignedTxns.filter(t => t.state === 'COMPLETED' || ['Completed', 'Approved', 'Confirmed Fraud', 'Declined', 'Escalated'].includes(t.review_status));
        const dispCompleted = assignedDisputes.filter(d => d.status === 'Closed' || d.status === 'Completed');
        const totalCompleted = tasksCompleted.length + dispCompleted.length;
        
        const totalAssignedTasks = assignedTxns.length;
        const totalAssignedDisputes = assignedDisputes.length;
        
        // Decisions breakdown
        const decisionCounts = { 'Approved': 0, 'Confirmed Fraud': 0, 'Escalated': 0 };
        assignedTxns.forEach(t => {
            if (t.review_status === 'Approved') decisionCounts['Approved']++;
            if (t.review_status === 'Confirmed Fraud') decisionCounts['Confirmed Fraud']++;
            if (t.review_status === 'Escalated') decisionCounts['Escalated']++;
        });
        
        // Fraud Patterns breakdown
        const patternCounts = {};
        assignedTxns.forEach(t => {
            const flag = t.primary_flag || 'Unknown';
            patternCounts[flag] = (patternCounts[flag] || 0) + 1;
        });
        
        // Risk Heatmap data
        const riskHeatmapHtml = assignedTxns.slice(0, 15).map(t => {
            const score = t.risk_score || 0;
            let bg = score >= 70 ? 'rgba(239, 68, 68, 0.1)' : (score >= 40 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.1)');
            let color = score >= 70 ? '#EF4444' : (score >= 40 ? '#F59E0B' : '#10B981');
            return `<div style="padding: 1rem; border-radius: var(--radius-base); background: ${bg}; border-left: 4px solid ${color}; display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                <div>
                    <div style="font-weight: 600; font-size: 13px;">${t.transaction_id || t.id}</div>
                    <div style="font-size: 11px; color: var(--text-muted);">${t.customer_name || 'Unknown'} • ₹${parseFloat(t.amount || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</div>
                </div>
                <div style="text-align: right;">
                    <div style="font-weight: 700; color: ${color};">${score}/100</div>
                    <div style="font-size: 11px; color: var(--text-muted);">${t.state || 'PENDING'}</div>
                </div>
            </div>`;
        }).join('') || '<div style="color: var(--text-muted); text-align: center; padding: 2rem;">No cases to display in heat map.</div>';
        
        container.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                <h1 class="font-display" style="margin: 0;">Analyst Dashboard</h1>
                <span class="badge" style="background: var(--bg-secondary); color: var(--text-primary);">Live Data</span>
            </div>
            
            <!-- Metrics -->
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; margin-bottom: 2rem;">
                <div class="surface" style="padding: 1.5rem; border-left: 4px solid #2563EB;">
                    <div class="text-xs font-semibold" style="color: var(--text-muted); text-transform: uppercase;">Assigned Tasks</div>
                    <div class="font-display" style="font-size: 30px; margin-top: 0.5rem; color: var(--text-primary);">${totalAssignedTasks}</div>
                </div>
                <div class="surface" style="padding: 1.5rem; border-left: 4px solid #8B5CF6;">
                    <div class="text-xs font-semibold" style="color: var(--text-muted); text-transform: uppercase;">Assigned Disputes</div>
                    <div class="font-display" style="font-size: 30px; margin-top: 0.5rem; color: var(--text-primary);">${totalAssignedDisputes}</div>
                </div>
                <div class="surface" style="padding: 1.5rem; border-left: 4px solid #F59E0B;">
                    <div class="text-xs font-semibold" style="color: var(--text-muted); text-transform: uppercase;">Under Review</div>
                    <div class="font-display" style="font-size: 30px; margin-top: 0.5rem; color: var(--text-primary);">${totalUnderReview}</div>
                </div>
                <div class="surface" style="padding: 1.5rem; border-left: 4px solid #10B981;">
                    <div class="text-xs font-semibold" style="color: var(--text-muted); text-transform: uppercase;">Completed Cases</div>
                    <div class="font-display" style="font-size: 30px; margin-top: 0.5rem; color: var(--text-primary);">${totalCompleted}</div>
                </div>
            </div>
            
            <!-- Charts / Heatmaps -->
            <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 2rem;">
                <div style="display: flex; flex-direction: column; gap: 2rem;">
                    <div class="surface" style="padding: 1.5rem; height: 100%;">
                        <h3 class="font-display" style="margin-bottom: 1.5rem; font-size: 16px;">Fraud Patterns (Assigned Cases)</h3>
                        <div style="display: flex; flex-direction: column; gap: 1rem;">
                            ${Object.entries(patternCounts).length > 0 ? Object.entries(patternCounts).sort((a,b) => b[1]-a[1]).map(([pattern, count]) => {
                                const pct = Math.round((count / Math.max(1, assignedTxns.length)) * 100);
                                return `
                                <div>
                                    <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 500; margin-bottom: 0.25rem;">
                                        <span>${pattern}</span>
                                        <span>${count} cases (${pct}%)</span>
                                    </div>
                                    <div style="width: 100%; height: 8px; background: #E5E7EB; border-radius: 4px; overflow: hidden;">
                                        <div style="height: 100%; width: ${pct}%; background: #3B82F6;"></div>
                                    </div>
                                </div>
                                `;
                            }).join('') : '<div style="color: var(--text-muted); text-align: center;">No patterns to display.</div>'}
                        </div>
                    </div>
                    
                    <div class="surface" style="padding: 1.5rem;">
                        <h3 class="font-display" style="margin-bottom: 1.5rem; font-size: 16px;">Decision Breakdown</h3>
                        <div style="display: flex; justify-content: space-between; align-items: center; text-align: center;">
                            <div>
                                <div style="font-size: 24px; font-weight: 700; color: #10B981;">${decisionCounts['Approved']}</div>
                                <div style="font-size: 12px; color: var(--text-muted); text-transform: uppercase;">Approved</div>
                            </div>
                            <div>
                                <div style="font-size: 24px; font-weight: 700; color: #EF4444;">${decisionCounts['Confirmed Fraud']}</div>
                                <div style="font-size: 12px; color: var(--text-muted); text-transform: uppercase;">Confirmed Fraud</div>
                            </div>
                            <div>
                                <div style="font-size: 24px; font-weight: 700; color: #F59E0B;">${decisionCounts['Escalated']}</div>
                                <div style="font-size: 12px; color: var(--text-muted); text-transform: uppercase;">Escalated</div>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div class="surface" style="padding: 1.5rem;">
                    <h3 class="font-display" style="margin-bottom: 1.5rem; font-size: 16px;">Risk Heat Map (Recent)</h3>
                    <div style="max-height: 400px; overflow-y: auto; padding-right: 0.5rem;">
                        ${riskHeatmapHtml}
                    </div>
                </div>
            </div>
        `;
    }).catch(e => {
        container.innerHTML = `<div style="padding: 2rem; color: #EF4444; text-align: center;">Error loading dashboard: ${e.message}</div>`;
    });
}
function renderSeniorDashboard(container) {
    container.innerHTML = `
        <div style="width: 100%; height: calc(100vh - 64px); overflow: hidden;">
            <iframe src="/fraud_signal_dashboard.html" style="width: 100%; height: 100%; border: none;"></iframe>
        </div>
    `;
}

function checkApprovalAuthority(txn) {
    const JUNIOR_LIMIT = 50000;
    const JUNIOR_RISK_THRESHOLD = 40;
    
    // Parse values robustly
    const score = parseInt(txn.risk_score || txn.score || 0);
    // Parse amount, removing any commas or currency symbols
    const amountStr = String(txn.amount || '0').replace(/[^0-9.-]+/g, "");
    const amount = parseFloat(amountStr) || 0;
    const deviceAge = parseInt(txn.device_age_days || 0);
    const failedLogins = parseInt(txn.failed_logins || 0);
    const ipMismatch = txn.ip_country_mismatch === '1' || txn.ip_country_mismatch === 'True' || txn.ip_country_mismatch === true || String(txn.ip_country_mismatch).toLowerCase() === 'yes';
    const foreignRequest = txn.foreign_request === '1' || txn.foreign_request === 'True' || txn.foreign_request === true;

    const canApprove = 
        score < JUNIOR_RISK_THRESHOLD &&
        amount < JUNIOR_LIMIT &&
        deviceAge > 30 &&
        failedLogins === 0 &&
        !ipMismatch &&
        !foreignRequest;
    
    return {
        canApprove,
        score,
        amount,
        deviceAge,
        failedLogins,
        ipMismatch,
        foreignRequest,
        JUNIOR_LIMIT,
        JUNIOR_RISK_THRESHOLD
    };
}

function renderAuthorityCheck(txn) {
    const auth = checkApprovalAuthority(txn);
    
    return `
        <div class="authority-check" style="padding: 1rem; border-radius: 8px; background: ${auth.canApprove ? '#E8F5E9' : '#FFF3E0'}; border: 1px solid ${auth.canApprove ? '#4CAF50' : '#FF9800'}; margin-bottom: 1.5rem;">
            <h4 style="margin: 0 0 0.5rem 0; font-family: var(--font-display); color: ${auth.canApprove ? '#2E7D32' : '#E65100'};"><i class="fas ${auth.canApprove ? 'fa-check-circle' : 'fa-exclamation-triangle'}"></i> Approval Authority Check</h4>
            <div style="font-size: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;">
                <div style="color: ${auth.score < auth.JUNIOR_RISK_THRESHOLD ? '#2E7D32' : '#c62828'}">
                    ${auth.score < auth.JUNIOR_RISK_THRESHOLD ? '<i class="fas fa-check"></i>' : '<i class="fas fa-times"></i>'} Risk Score: ${auth.score}/100 (Limit: ${auth.JUNIOR_RISK_THRESHOLD})
                </div>
                <div style="color: ${auth.amount < auth.JUNIOR_LIMIT ? '#2E7D32' : '#c62828'}">
                    ${auth.amount < auth.JUNIOR_LIMIT ? '<i class="fas fa-check"></i>' : '<i class="fas fa-times"></i>'} Amount: ₹${auth.amount.toLocaleString('en-IN')} (Limit: ₹${auth.JUNIOR_LIMIT.toLocaleString('en-IN')})
                </div>
                <div style="color: ${auth.deviceAge > 30 ? '#2E7D32' : '#c62828'}">
                    ${auth.deviceAge > 30 ? '<i class="fas fa-check"></i>' : '<i class="fas fa-times"></i>'} Device Age: ${auth.deviceAge} days (Min: 30)
                </div>
                <div style="color: ${auth.failedLogins === 0 ? '#2E7D32' : '#c62828'}">
                    ${auth.failedLogins === 0 ? '<i class="fas fa-check"></i>' : '<i class="fas fa-times"></i>'} Failed Logins: ${auth.failedLogins} (Max: 0)
                </div>
                <div style="color: ${!auth.ipMismatch ? '#2E7D32' : '#c62828'}">
                    ${!auth.ipMismatch ? '<i class="fas fa-check"></i>' : '<i class="fas fa-times"></i>'} IP Mismatch: ${auth.ipMismatch ? 'Yes' : 'No'}
                </div>
                <div style="color: ${!auth.foreignRequest ? '#2E7D32' : '#c62828'}">
                    ${!auth.foreignRequest ? '<i class="fas fa-check"></i>' : '<i class="fas fa-times"></i>'} Foreign Request: ${auth.foreignRequest ? 'Yes' : 'No'}
                </div>
            </div>
            <div style="margin-top: 0.75rem; font-weight: 600; color: ${auth.canApprove ? '#2E7D32' : '#E65100'};">
                ${auth.canApprove ? '✅ YOU CAN APPROVE THIS TRANSACTION' : '⚠️ CANNOT APPROVE - EXCEEDS LIMITS'}
            </div>
        </div>
    `;
}

function renderInvestigationWorkspace(container) {
    const c = window.currentInvestigatingCase;
    if (!c) {
        container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading active workload...</p></div>`;
        
        Promise.all([
            fetch(`/api/transactions`).then(r => r.json()),
            fetch(`/api/disputes/queue?role=junior_analyst&username=${encodeURIComponent(currentUserProfile.full_name)}`).then(r => r.json())
        ]).then(([txns, dispRes]) => {
            const assignedTxns = (txns || []).filter(t => t.assigned_to === currentUserProfile.full_name || t.state === 'ASSIGNED_TO_JUNIOR');
            const assignedDisputes = (dispRes.data || []).filter(d => d.assigned_to === currentUserProfile.full_name);
            
            const processingTxns = assignedTxns.filter(t => t.state === 'ASSIGNED_TO_JUNIOR' || t.state === 'UNDER_REVIEW' || t.review_status === 'Under Review' || !t.review_status);
            const completedTxns = assignedTxns.filter(t => t.state === 'COMPLETED' || t.state === 'APPROVED' || t.state === 'CONFIRMED_FRAUD' || ['Completed', 'Approved', 'Confirmed Fraud', 'Declined', 'Escalated'].includes(t.review_status));
            
            const processingDisputes = assignedDisputes.filter(d => d.status === 'Assigned' || d.status === 'Under Review');
            const completedDisputes = assignedDisputes.filter(d => d.status === 'Closed' || d.status === 'Completed');
            
            const renderTxnRow = t => `
                <div style="padding: 1rem; border-bottom: 1px solid var(--border-primary); display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-weight: 500;">${t.transaction_id || t.id}</div>
                        <div style="font-size: var(--text-xs); color: var(--text-muted);">${t.customer_name || 'Customer'} • ₹${parseFloat(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    </div>
                    <button class="btn btn-outline" style="padding: 0.25rem 0.75rem; font-size: var(--text-xs);" onclick="investigateRealCase('${t.transaction_id || t.id}', ${t.amount || 0}, 'OPEN', ${t.risk_score || 0}, 'High')">Investigate</button>
                </div>
            `;
            
            const renderDispRow = d => `
                <div style="padding: 1rem; border-bottom: 1px solid var(--border-primary); display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-weight: 500;">${d.dispute_id} <span class="text-muted" style="font-size: 11px;">(${d.transaction_id})</span></div>
                        <div style="font-size: var(--text-xs); color: var(--text-muted);">${d.customer_name} • ₹${parseFloat(d.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    </div>
                    <button class="btn btn-outline" style="padding: 0.25rem 0.75rem; font-size: var(--text-xs);" onclick="investigateDispute('${d.dispute_id}', '${d.transaction_id}')">Investigate</button>
                </div>
            `;
            
            container.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                    <h1 class="font-display" style="margin: 0;">Investigation Workspace</h1>
                </div>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
                    <div class="surface" style="padding: 0; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); overflow: hidden;">
                        <div style="padding: 1rem 1.5rem; background: rgba(37, 99, 235, 0.05); border-bottom: 1px solid var(--border-primary);">
                            <h3 style="margin: 0; color: var(--accent); font-size: var(--text-base);">Active Transactions</h3>
                        </div>
                        ${processingTxns.length > 0 ? processingTxns.map(renderTxnRow).join('') : '<div style="padding: 2rem; text-align: center; color: var(--text-muted);">No active transactions.</div>'}
                        
                        ${completedTxns.length > 0 ? `
                        <div style="padding: 0.75rem 1.5rem; background: var(--bg-secondary); border-top: 1px solid var(--border-primary); border-bottom: 1px solid var(--border-primary); font-size: var(--text-xs); font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Completed</div>
                        ${completedTxns.map(renderTxnRow).join('')}
                        ` : ''}
                    </div>
                    
                    <div class="surface" style="padding: 0; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); overflow: hidden;">
                        <div style="padding: 1rem 1.5rem; background: rgba(245, 158, 11, 0.05); border-bottom: 1px solid var(--border-primary);">
                            <h3 style="margin: 0; color: #D97706; font-size: var(--text-base);">Active Disputes</h3>
                        </div>
                        ${processingDisputes.length > 0 ? processingDisputes.map(renderDispRow).join('') : '<div style="padding: 2rem; text-align: center; color: var(--text-muted);">No active disputes.</div>'}
                        
                        ${completedDisputes.length > 0 ? `
                        <div style="padding: 0.75rem 1.5rem; background: var(--bg-secondary); border-top: 1px solid var(--border-primary); border-bottom: 1px solid var(--border-primary); font-size: var(--text-xs); font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Completed</div>
                        ${completedDisputes.map(renderDispRow).join('')}
                        ` : ''}
                    </div>
                </div>
            `;
        }).catch(e => {
            container.innerHTML = `<div style="padding: 2rem; color: var(--severity-high);">Error loading dashboard: ${e.message}</div>`;
        });
        return;
    }
    
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading investigation data...</p></div>`;
    
    fetch(`/api/transactions/${c.id}`)
        .then(r => r.json())
        .then(data => {
            window.currentlyLoadedTransaction = data;
            const shapRaw = data.feature_importances;
            let shap = {};
            if (shapRaw && typeof shapRaw === 'string') {
                try { shap = JSON.parse(shapRaw); } catch(e) {}
            } else if (shapRaw && typeof shapRaw === 'object') {
                shap = shapRaw;
            }
            const hasShap = Object.keys(shap).length > 0;
            
            // Format actual values
            const name = data.customer_name || 'Unknown Customer';
            const amt = data.amount ? parseFloat(data.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00';
            const payType = data.type || 'Transfer';
            const score = data.risk_score || c.score || 0;
            const primaryFlag = data.primary_flag || 'Unknown Pattern';
            const deviceAge = data.device_age_days || 0;
            const failedLogins = data.failed_logins || 0;
            const ipMismatch = data.ip_country_mismatch === '1' || data.ip_country_mismatch === 'True' || data.ip_country_mismatch === true ? 'Yes' : 'No';
            
            let disputeHeaderHtml = '';
            if (data.dispute_id) {
                disputeHeaderHtml = `
                    <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-left: 4px solid var(--accent); background: var(--bg-secondary);">
                        <h3 class="font-display" style="margin: 0 0 1rem 0; font-size: var(--text-base); color: var(--accent);"><i class="fas fa-balance-scale"></i> Customer Dispute Details</h3>
                        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; font-size: var(--text-sm);">
                            <div><strong>Customer Name:</strong> ${name}</div>
                            <div><strong>Transaction ID:</strong> ${data.transaction_id || c.id}</div>
                            <div><strong>Dispute Reason:</strong> ${data.dispute_reason || 'N/A'}</div>
                            <div style="grid-column: span 2; margin-top: 0.5rem;">
                                <strong>Customer Description:</strong>
                                <blockquote style="margin: 0.5rem 0 0 0; padding: 0.5rem 1rem; border-left: 3px solid var(--border-primary); background: var(--bg-primary); font-style: italic;">
                                    "${data.dispute_description || 'No description provided.'}"
                                </blockquote>
                            </div>
                        </div>
                    </div>
                `;
            }
            
            // Generate dynamic checklist based on actual SHAP features
            let dynamicChecklistHtml = '';
            if (hasShap) {
                let totalImpact = Object.values(shap).reduce((a,b) => a + Math.abs(b), 0) || 1;
                Object.keys(shap).slice(0,5).forEach((k, index) => {
                    let weight = Math.round((Math.abs(shap[k]) / totalImpact) * 100);
                    let featureName = k.replace(/_/g, ' ');
                    let question = '';
                    
                    if (k.includes('velocity')) {
                        question = `Has the customer made this many transactions in the time period shown by ${featureName}?`;
                    } else if (k.includes('device')) {
                        question = `Is this device known to the customer? Check device history for fraud involvement.`;
                    } else if (k.includes('foreign')) {
                        question = `Did the customer confirm this was an international transaction?`;
                    } else if (k.includes('failed_login')) {
                        question = `Are the failed login attempts explained by legitimate user error?`;
                    } else if (k.includes('income') || k.includes('credit')) {
                        question = `Is this transaction amount consistent with the customer's income/credit profile?`;
                    } else {
                        question = `Review the ${featureName} value - is this consistent with customer's normal behavior?`;
                    }
                    
                    dynamicChecklistHtml += `
                        <label style="display: flex; gap: 8px; align-items: flex-start;">
                            <input type="checkbox" style="margin-top: 3px; width: auto;" data-feature="${k}">
                            <span><strong>[${featureName} - ${weight}% impact]</strong> ${question}</span>
                        </label>
                    `;
                });
            } else {
                dynamicChecklistHtml = '<div style="color: var(--text-muted); font-size: 13px;">No feature data available for checklist.</div>';
            }
            
            // Generate Key Drivers HTML
            let driversHtml = '';
            if (hasShap) {
                let totalImpact = Object.values(shap).reduce((a,b) => a + Math.abs(b), 0) || 1;
                Object.keys(shap).slice(0,4).forEach(k => {
                    let weight = Math.round((Math.abs(shap[k]) / totalImpact) * 100);
                    driversHtml += `
                        <div style="margin-bottom: 1.5rem;">
                            <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.5rem;">
                                <strong style="font-size: var(--text-base); color: var(--text-primary); text-transform: capitalize;">${k.replace(/_/g, ' ')}</strong>
                                <span class="font-data" style="color: var(--severity-high); font-weight: 600;">${weight}% Risk Weight</span>
                            </div>
                            <p style="font-size: var(--text-sm); color: var(--text-secondary); margin: 0;">• ${k.replace(/_/g, ' ')} (${weight}% impact): This feature heavily influences the risk score for this transaction.</p>
                        </div>
                    `;
                });
            } else {
                driversHtml = '<div style="color: var(--text-muted); font-size: 13px;">No feature data available to explain risk drivers.</div>';
            }

            container.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 1.5rem;">
                    <div>
                        <h1 class="font-display" style="margin-bottom: 0.5rem;">${primaryFlag}</h1>
                        <div class="text-muted" style="font-size: var(--text-sm);">${name} · <span class="font-data">${c.id}</span></div>
                    </div>
                    <div style="display: flex; gap: 1rem; align-items: center;">
                        <button class="btn btn-outline" style="padding: 8px 16px; font-size: 12px;" onclick="window.currentInvestigatingCase = null; renderInvestigationWorkspace(document.getElementById('main-content'));">
                            <i class="fas fa-arrow-left"></i> Back to Investigate Workspace
                        </button>
                        <button class="btn btn-outline" style="padding: 8px 16px; font-size: 12px;" onclick="explainLikeImNew()">
                            <i class="fas fa-graduation-cap"></i> Explain like I'm new
                        </button>
                        ${StatusBadge(c.state)}
                    </div>
                </div>
                
                ${disputeHeaderHtml}
                
                <!-- Top Header Stats -->
                <div class="dashboard-grid" style="grid-template-columns: repeat(5, 1fr); margin-bottom: 2rem;">
                    <div class="surface" style="padding: 1rem; border-top: 3px solid ${score >= 70 ? 'var(--severity-high)' : (score >= 40 ? 'var(--severity-medium)' : 'var(--severity-low)')};">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase;">Risk Score</div>
                        <div class="font-display text-xl" style="color: ${score >= 70 ? 'var(--severity-high)' : (score >= 40 ? 'var(--severity-medium)' : 'var(--severity-low)')};">${score}</div>
                    </div>
                    <div class="surface" style="padding: 1rem;">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase;">Amount</div>
                        <div class="font-data text-xl">₹${amt}</div>
                    </div>
                    <div class="surface" style="padding: 1rem;">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase;">Device Age</div>
                        <div class="font-display text-xl">${deviceAge} days</div>
                    </div>
                    <div class="surface" style="padding: 1rem;">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase;">Failed Logins</div>
                        <div class="font-display text-xl">${failedLogins} attempts</div>
                    </div>
                    <div class="surface" style="padding: 1rem;">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase;">Geo IP Mismatch</div>
                        <div class="font-display text-xl">${ipMismatch}</div>
                    </div>
                </div>
                
                <div class="investigation-grid" style="grid-template-columns: 2fr 1fr;">
                    <!-- LEFT COLUMN: Explanations -->
                    <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                        <div class="surface" style="padding: 1.5rem;">
                            <h3 class="font-display" style="margin-bottom: 1.5rem; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-robot" style="color: var(--accent);"></i> Executive Risk Explanation
                            </h3>
                            
                            <h4 style="font-size: var(--text-sm); font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">📋 WHAT HAPPENED</h4>
                            <p style="font-size: var(--text-sm); margin-bottom: 1.5rem;">A ${payType} transaction was made by ${name} for ₹${amt}. The machine learning risk score is ${score}/100, and the primary flag identified is ${primaryFlag}.</p>
                            
                            <h4 style="font-size: var(--text-sm); font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">🔴 WHY IT'S SUSPICIOUS</h4>
                            <div style="font-size: var(--text-sm); margin-bottom: 1.5rem;">
                                ${hasShap ? Object.keys(shap).slice(0,3).map(k => `<p style="margin-bottom: 0.25rem; text-transform: capitalize;">• ${k.replace(/_/g, ' ')}: Contributed significantly to the risk score.</p>`).join('') : '<p style="margin-bottom: 0.25rem;">• No detailed feature explanations available from the model.</p>'}
                            </div>
                            
                            <h4 style="font-size: var(--text-sm); font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">💡 WHAT THIS MEANS</h4>
                            <p style="font-size: var(--text-sm);">These signals together paint a picture of possible fraud, as the customer's payment behavior is unusual and triggers the ${primaryFlag} alert.</p>
                        </div>
                        
                        <div class="surface" style="padding: 1.5rem;">
                            <h3 class="font-display" style="margin-bottom: 1rem;">📊 Similar Case Rate Context</h3>
                            <p style="font-size: var(--text-sm); line-height: 1.6;">The two most similar cases to this transaction are ${c.id} and TXN824A840DB40A6C76. Both cases have a high risk score and a primary flag of Velocity Spike. The customer profiles are also similar. The senior analyst should review the case and consider the risk score. If the risk score is high, the analyst should decline the transaction. If the risk score is medium, the analyst should escalate the case for further review.</p>
                        </div>
                        
                        <div class="surface" style="padding: 1.5rem;">
                            <h3 class="font-display" style="margin-bottom: 1.5rem;">Key Risk Driver Feature Importances</h3>
                            ${driversHtml}
                        </div>
                    </div>
                    
                    <!-- RIGHT COLUMN: Tools & Actions -->
                    <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                        <div class="surface" style="padding: 1.5rem; background: var(--bg-secondary);">
                            <h3 class="font-display" style="margin-bottom: 1rem; font-size: var(--text-base);">Dynamic Verification Checklist</h3>
                            <p style="font-size: 11px; color: var(--text-muted); margin-bottom: 1rem;">Generated from this case's actual SHAP features</p>
                            <div style="font-size: var(--text-sm); display: flex; flex-direction: column; gap: 0.75rem;">
                                ${dynamicChecklistHtml}
                            </div>
                        </div>
                        
                        <div class="surface" style="padding: 1.5rem;">
                            <h3 class="font-display" style="margin-bottom: 1rem; font-size: var(--text-base);">Ask Senior (Before Escalation)</h3>
                            <p style="font-size: 11px; color: var(--text-muted); margin-bottom: 1rem;">Get senior input before formal escalation</p>
                            <div id="senior-comments" style="font-size: var(--text-sm); display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; max-height: 150px; overflow-y: auto;">
                                <div style="background: var(--bg-secondary); padding: 0.75rem; border-radius: var(--radius-md); font-style: italic; color: var(--text-muted);">
                                    No senior comments yet. Ask a question above before escalating.
                                </div>
                            </div>
                            <div style="display: flex; gap: 0.5rem;">
                                <input type="text" id="senior-question" placeholder="Ask senior analyst a question..." style="flex: 1; padding: 8px; font-size: 12px;">
                                <button class="btn btn-outline" style="padding: 8px 12px; font-size: 12px;" onclick="askSenior()">Ask</button>
                            </div>
                        </div>
                        
                        <div class="surface" style="padding: 0; display: flex; flex-direction: column; height: 600px;">
                            <div style="padding: 1rem; border-bottom: 1px solid var(--border-primary); background: var(--accent-light);">
                                <h3 class="font-display" style="font-size: var(--text-base); color: var(--accent);">💬 Fraud Coach Chat</h3>
                                <div style="font-size: 11px; color: var(--text-secondary);">Ask the Coach about the feature importances, rules, or historical flags of this user profile.</div>
                            </div>
                            
                            <div style="padding: 0.5rem; border-bottom: 1px solid var(--border-primary); background: var(--bg-secondary); max-height: 250px; overflow-y: auto;">
                                <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); margin: 0.5rem; text-transform: uppercase;">Quick Questions</div>
                                
                                <details style="margin-bottom: 0.25rem;">
                                    <summary style="cursor: pointer; padding: 0.5rem; font-size: 12px; font-weight: 500; background: var(--bg-primary); border-radius: var(--radius-sm); outline: none; border: 1px solid var(--border-primary);">
                                        Transaction Risk Assessment
                                    </summary>
                                    <div style="padding: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Why was this transaction flagged? What are the main contributing factors?')">Why was this transaction flagged? What are the main contributing factors?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What specific fraud patterns does this transaction match from our historical database?')">What specific fraud patterns does this transaction match from our historical database?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Is the risk score primarily driven by device behavior, transaction velocity, or customer profile anomalies?')">Is the risk score primarily driven by device behavior, transaction velocity, or customer profile anomalies?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('How does this transaction compare to similar cases that were confirmed as fraud vs. legitimate?')">How does this transaction compare to similar cases that were confirmed as fraud vs. legitimate?</button>
                                    </div>
                                </details>

                                <details style="margin-bottom: 0.25rem;">
                                    <summary style="cursor: pointer; padding: 0.5rem; font-size: 12px; font-weight: 500; background: var(--bg-primary); border-radius: var(--radius-sm); outline: none; border: 1px solid var(--border-primary);">
                                        Device & Session Analysis
                                    </summary>
                                    <div style="padding: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Is the device age considered normal for this customer\\'s typical usage pattern?')">Is the device age considered normal for this customer's typical usage pattern?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What does the failed login count indicate about potential account takeover attempts?')">What does the failed login count indicate about potential account takeover attempts?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Should I be concerned about the IP country mismatch given this customer\\'s historical location patterns?')">Should I be concerned about the IP country mismatch given this customer's historical location patterns?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Is the session duration consistent with legitimate online banking behavior?')">Is the session duration consistent with legitimate online banking behavior?</button>
                                    </div>
                                </details>

                                <details style="margin-bottom: 0.25rem;">
                                    <summary style="cursor: pointer; padding: 0.5rem; font-size: 12px; font-weight: 500; background: var(--bg-primary); border-radius: var(--radius-sm); outline: none; border: 1px solid var(--border-primary);">
                                        Transaction Velocity & Pattern
                                    </summary>
                                    <div style="padding: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Are the recent transaction counts unusual for this customer based on their historical activity?')">Are the recent transaction counts unusual for this customer based on their historical activity?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Does the payment behavior profile match this customer\\'s established spending patterns?')">Does the payment behavior profile match this customer's established spending patterns?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Is the balance drain consistent with the transaction amount, or could there be multiple simultaneous withdrawals?')">Is the balance drain consistent with the transaction amount, or could there be multiple simultaneous withdrawals?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Should the transaction velocity trigger an automatic escalation?')">Should the transaction velocity trigger an automatic escalation?</button>
                                    </div>
                                </details>

                                <details style="margin-bottom: 0.25rem;">
                                    <summary style="cursor: pointer; padding: 0.5rem; font-size: 12px; font-weight: 500; background: var(--bg-primary); border-radius: var(--radius-sm); outline: none; border: 1px solid var(--border-primary);">
                                        Customer Profile & Credit
                                    </summary>
                                    <div style="padding: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Is this transaction amount within the customer\\'s typical spending range given their income?')">Is this transaction amount within the customer's typical spending range given their income?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('How does the credit risk score correlate with the fraud model\\'s risk assessment?')">How does the credit risk score correlate with the fraud model's risk assessment?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Is the proposed credit limit appropriate given the customer\\'s income and credit utilization?')">Is the proposed credit limit appropriate given the customer's income and credit utilization?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Does the customer\\'s employment status and housing status align with their transaction patterns?')">Does the customer's employment status and housing status align with their transaction patterns?</button>
                                    </div>
                                </details>

                                <details style="margin-bottom: 0.25rem;">
                                    <summary style="cursor: pointer; padding: 0.5rem; font-size: 12px; font-weight: 500; background: var(--bg-primary); border-radius: var(--radius-sm); outline: none; border: 1px solid var(--border-primary);">
                                        Action-Oriented Decision
                                    </summary>
                                    <div style="padding: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What specific verification steps should I take before approving this transaction?')">What specific verification steps should I take before approving this transaction?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Based on the similar case context, should I recommend APPROVE, DECLINE, or ESCALATE to a senior analyst?')">Based on the similar case context, should I recommend APPROVE, DECLINE, or ESCALATE to a senior analyst?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What additional documentation or customer contact would strengthen my decision?')">What additional documentation or customer contact would strengthen my decision?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Are there any regulatory or compliance considerations I should be aware of for this type of transaction?')">Are there any regulatory or compliance considerations I should be aware of for this type of transaction?</button>
                                    </div>
                                </details>

                                <details style="margin-bottom: 0.25rem;">
                                    <summary style="cursor: pointer; padding: 0.5rem; font-size: 12px; font-weight: 500; background: var(--bg-primary); border-radius: var(--radius-sm); outline: none; border: 1px solid var(--border-primary);">
                                        Learning & Training
                                    </summary>
                                    <div style="padding: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What key indicators should I look for in future transactions to identify similar fraud patterns?')">What key indicators should I look for in future transactions to identify similar fraud patterns?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('How can I explain this fraud risk to the customer in simple, non-technical language?')">How can I explain this fraud risk to the customer in simple, non-technical language?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What distinguishes this suspicious pattern from legitimate high-value transactions?')">What distinguishes this suspicious pattern from legitimate high-value transactions?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What red flags did I miss that would have helped me identify this risk earlier?')">What red flags did I miss that would have helped me identify this risk earlier?</button>
                                    </div>
                                </details>

                                <details style="margin-bottom: 0.25rem;">
                                    <summary style="cursor: pointer; padding: 0.5rem; font-size: 12px; font-weight: 500; background: var(--bg-primary); border-radius: var(--radius-sm); outline: none; border: 1px solid var(--border-primary);">
                                        Escalation Criteria
                                    </summary>
                                    <div style="padding: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('At what threshold should this case be escalated to a senior fraud analyst?')">At what threshold should this case be escalated to a senior fraud analyst?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('Does the combination of device age, failed logins, and IP mismatch meet our auto-escalation criteria?')">Does the combination of device age, failed logins, and IP mismatch meet our auto-escalation criteria?</button>
                                        <button class="btn btn-outline" style="text-align: left; padding: 4px 8px; font-size: 11px; white-space: normal;" onclick="sendQuickQuestion('What specific factors make this case too complex for a junior analyst to decide independently?')">What specific factors make this case too complex for a junior analyst to decide independently?</button>
                                    </div>
                                </details>
                            </div>

                            <div style="flex: 1; padding: 1rem; overflow-y: auto; font-size: var(--text-sm); display: flex; flex-direction: column; gap: 1rem;" id="chat-messages">
                                <div style="background: var(--bg-secondary); padding: 0.75rem; border-radius: var(--radius-md); align-self: flex-start; max-width: 90%;">
                                    Coaching Session initialized. Select a quick question above or type your own.
                                </div>
                            </div>
                            <div style="padding: 1rem; border-top: 1px solid var(--border-primary); display: flex; gap: 0.5rem;">
                                <input type="text" id="chat-input" placeholder="Ask a question about this risk..." style="flex: 1; padding: 8px; font-size: 12px;" onkeypress="if(event.key === 'Enter') sendChatMessage()">
                                <button class="btn btn-primary" style="padding: 8px 12px; font-size: 12px;" onclick="sendChatMessage()">Send</button>
                            </div>
                        </div>
                    </div>
                </div>
                
                <!-- ACTION FORM -->
                ${renderAuthorityCheck(data)}
                <div class="surface" style="padding: 1.5rem; margin-top: 1rem; border-top: 4px solid var(--border-primary);">
                    <h3 class="font-display" style="margin-bottom: 1.5rem;">Submit Recommendation Log</h3>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 1.5rem;">
                        <div>
                            <h4 style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">1. Evidence Verification Checklist</h4>
                            <div style="display: flex; flex-direction: column; gap: 0.25rem; font-size: 13px;">
                                <label><input type="checkbox" class="evidence-check" value="request_phone_call"> Request phone call to customer (requires senior approval)</label>
                                <label><input type="checkbox" class="evidence-check" value="device_verified"> Confirmed device registration</label>
                                <label><input type="checkbox" class="evidence-check" value="ip_validated"> Validated IP location</label>
                                <label><input type="checkbox" class="evidence-check" value="velocity_checked"> Checked transaction velocity</label>
                                <label><input type="checkbox" class="evidence-check" value="behavior_reviewed"> Reviewed payment behavior profile</label>
                                <label><input type="checkbox" class="evidence-check" value="income_verified"> Verified income vs transaction amount</label>
                            </div>
                        </div>
                        <div>
                            <h4 style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">2. Risk Factors Contributing to Decision</h4>
                            <div style="display: flex; flex-direction: column; gap: 0.25rem; font-size: 13px;">
                                <label><input type="checkbox" class="risk-factor" value="new_device" ${data.device_age_days < 30 ? 'checked' : ''}> New device (< 30 days)</label>
                                <label><input type="checkbox" class="risk-factor" value="failed_logins" ${data.failed_logins > 0 ? 'checked' : ''}> Failed login attempts</label>
                                <label><input type="checkbox" class="risk-factor" value="ip_mismatch" ${(data.ip_country_mismatch === '1' || data.ip_country_mismatch === 'True' || data.ip_country_mismatch === true) ? 'checked' : ''}> IP country mismatch</label>
                                <label><input type="checkbox" class="risk-factor" value="foreign_request" ${data.foreign_request ? 'checked' : ''}> Foreign transaction request</label>
                                <label><input type="checkbox" class="risk-factor" value="high_velocity"> Unusual transaction velocity</label>
                                <label><input type="checkbox" class="risk-factor" value="high_amount"> High transaction amount for income level</label>
                            </div>
                        </div>
                    </div>

                    <div style="margin-bottom: 1.5rem;">
                        <h4 style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">3. Confidence Level</h4>
                        <div style="display: flex; align-items: center; gap: 1rem;">
                            <input type="range" id="confidence-slider" min="0" max="100" value="50" style="flex: 1; cursor: pointer;" oninput="document.getElementById('confidence-val').innerText = this.value + '%'">
                            <span id="confidence-val" style="font-weight: 600; width: 40px; text-align: right; color: var(--text-primary);">50%</span>
                        </div>
                    </div>

                    <div style="margin-bottom: 1.5rem;">
                        <label style="display: block; font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">5. Justification Notes</label>
                        <textarea id="action-notes" rows="3" placeholder="Detail the evidence and checks completed..." style="width: 100%; padding: 8px; border: 1px solid var(--border-primary); border-radius: 4px;"></textarea>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 1.5rem;">
                        <div>
                            <h4 style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">6. Follow-up Actions</h4>
                            <div style="display: flex; flex-direction: column; gap: 0.25rem; font-size: 13px;">
                                <label><input type="checkbox" class="followup-check" value="recommend_sar"> Recommend SAR filing (requires senior approval)</label>
                                <label><input type="checkbox" class="followup-check" value="request_notification"> Request customer notification (requires senior approval)</label>
                            </div>
                        </div>
                        <div>
                            <h4 style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">7. Regulatory Flags</h4>
                            <div style="display: flex; flex-direction: column; gap: 0.25rem; font-size: 13px;">
                                <label><input type="checkbox" class="reg-check" value="sar_required"> SAR required</label>
                                <label><input type="checkbox" class="reg-check" value="aml_threshold"> AML threshold exceeded</label>
                                <label><input type="checkbox" class="reg-check" value="privacy_data"> Privacy considerations</label>
                            </div>
                        </div>
                    </div>

                    <div style="margin-bottom: 1.5rem; padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                        <label style="display: block; font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">Recommendation Action</label>
                        <select id="action-select" style="max-width: 100%; padding: 8px; border: 1px solid var(--border-primary); border-radius: 4px;">
                            ${c.dispute_id ? `
                                <option value="ESCALATE_SENIOR" selected>Recommend Escalation to Senior</option>
                                <!-- <option value="REQUEST_INFO">Request Additional Verification</option> -->
                                <!-- <option value="HOLD">Hold for Further Review</option> -->
                            ` : `
                                ${checkApprovalAuthority(data).canApprove 
                                    ? '<option value="APPROVE">Approve (Within Authority)</option>' 
                                    : '<option value="APPROVE" disabled>Approve (Exceeds Limits - Cannot Select)</option>'}
                                <option value="ESCALATE_SENIOR" ${!checkApprovalAuthority(data).canApprove ? 'selected' : ''}>Recommend Escalation to Senior</option>
                                <!-- <option value="ESCALATE_MANAGER">Recommend Escalation to Fraud Manager ⚠️ (requires senior review first)</option> -->
                                <!-- <option value="REQUEST_INFO">Request Additional Verification</option> -->
                                <!-- <option value="RECOMMEND_SAR">Recommend SAR Filing (requires senior approval)</option> -->
                                <!-- <option value="HOLD">Hold for Further Review</option> -->
                            `}
                        </select>
                        ${(!c.dispute_id && !checkApprovalAuthority(data).canApprove) ? '<div style="color: #E65100; font-size: 12px; margin-top: 4px;">⚠️ This transaction exceeds your approval limits. You must select an escalation or hold action.</div>' : ''}
                    </div>

                    <div id="action-buttons">
                        <button class="btn btn-primary" onclick="submitLogDetermination('${c.id}')">Submit Determination</button>
                    </div>
                </div>
            `;
        });
}

window.submitLogDetermination = async function(txnId) {
    const action = document.getElementById('action-select').value;
    const notes = document.getElementById('action-notes').value;
    const confidence = document.getElementById('confidence-slider').value;
    
    // Gather checkboxes
    const getChecked = className => Array.from(document.querySelectorAll('.' + className)).filter(cb => cb.checked).map(cb => cb.value);
    
    const evidenceChecklist = getChecked('evidence-check');
    const riskFactors = getChecked('risk-factor');
    const followupActions = getChecked('followup-check');
    const regFlags = getChecked('reg-check');
    
    const payload = {
        transaction_id: txnId,
        action: action,
        actor_role: currentUserProfile.role,
        actor_name: currentUserProfile.full_name,
        notes: notes,
        confidence_level: parseInt(confidence),
        evidence_checklist: evidenceChecklist,
        risk_factors: riskFactors,
        followup_actions: followupActions,
        regulatory_flags: regFlags,
        junior_requests: [
            ...(evidenceChecklist.includes('request_phone_call') ? ['request_phone_call'] : []),
            ...(followupActions.includes('recommend_sar') ? ['recommend_sar'] : []),
            ...(followupActions.includes('request_notification') ? ['request_notification'] : [])
        ]
    };

    const btnContainer = document.getElementById('action-buttons');
    btnContainer.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
    
    try {
        const res = await fetch('/api/transactions/junior_action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        if (!res.ok) throw new Error(await res.text());
        
        btnContainer.innerHTML = `<div style="color: var(--severity-low); font-weight: 600;">Recommendation submitted: ${action.replace(/_/g, ' ')}</div>`;
        setTimeout(() => {
            window.currentInvestigatingCase = null;
            if (currentUserProfile && currentUserProfile.role) {
                navigate(ROLE_CONFIGS[currentUserProfile.role].defaultView);
            }
        }, 1500);
    } catch(e) {
        btnContainer.innerHTML = `<div style="color: red;">Error: ${e.message}</div>`;
    }
};

function renderSeniorEscalationDetail(container, id, backView = 'sa_escalated') {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading escalation data...</p></div>`;
    
    fetch(`/api/transactions/${id}`)
        .then(r => r.json())
        .then(data => {
            const shap = data.feature_importances || {};
            const primaryFlag = data.primary_flag || 'Unknown Pattern';
            const riskScore = data.risk_score || 0;
            const juniorNotes = data.review_notes || 'No notes provided by junior analyst.';
            
            if (data.dispute_id) {
                const formattedAmount = "₹" + parseFloat(data.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
                const juniorNotesText = data.analyst_notes || data.junior_justification || 'No notes provided by junior analyst.';
                const juniorRec = data.junior_recommendation ? data.junior_recommendation.replace(/_/g, ' ') : 'N/A';
                const juniorConfidence = (data.junior_confidence_level !== undefined ? data.junior_confidence_level : 50) + '%';
                const checklistHtml = (data.junior_evidence_checklist || []).map(item => `
                    <span style="display: inline-block; background: var(--bg-primary); padding: 2px 8px; border-radius: var(--radius-sm); border: 1px solid var(--border-primary); margin: 2px; font-size: var(--text-xs);"><i class="fas fa-check" style="color: green; margin-right: 4px;"></i>${item.replace(/_/g, ' ')}</span>
                `).join('') || '<span class="text-muted" style="font-style: italic;">None recorded</span>';

                container.innerHTML = `
                    <div style="max-width: 800px; margin: 0 auto; padding-bottom: 3rem; box-sizing: border-box;">
                        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                            <div style="display: flex; align-items: baseline; gap: 1rem;">
                                <button class="btn btn-outline" style="padding: 6px 12px; font-size: 12px;" onclick="navigate('${backView}')"><i class="fas fa-arrow-left"></i> Back</button>
                                <h1 class="font-display font-data">Dispute Investigation: ${data.dispute_id}</h1>
                            </div>
                            <span class="badge high" style="text-transform: uppercase;">${data.state || 'PENDING_SENIOR_REVIEW'}</span>
                        </div>

                        <!-- CUSTOMER DETAILS -->
                        <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary); box-sizing: border-box; width: 100%;">
                            <h3 class="font-display" style="margin: 0 0 1rem 0; font-size: var(--text-base); color: var(--accent); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-user"></i> Customer Details</h3>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; font-size: var(--text-sm);">
                                <div><strong>Customer Name:</strong> <span style="white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${data.customer_name || 'Unknown'}</span></div>
                                <div><strong>Transaction ID:</strong> <span style="font-family: monospace; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${data.transaction_id || id}</span></div>
                                <div><strong>Amount:</strong> <span style="font-weight: 600; color: var(--accent);">${formattedAmount}</span></div>
                            </div>
                        </div>

                        <!-- DISPUTE DETAILS -->
                        <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary); box-sizing: border-box; width: 100%;">
                            <h3 class="font-display" style="margin: 0 0 1rem 0; font-size: var(--text-base); color: var(--accent); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-exclamation-circle"></i> Dispute Details</h3>
                            <div style="display: flex; flex-direction: column; gap: 0.75rem; font-size: var(--text-sm);">
                                <div><strong>Reason:</strong> <span style="white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${data.dispute_reason || 'N/A'}</span></div>
                                <div style="margin-top: 0.25rem;">
                                    <strong>Customer Description:</strong>
                                    <p style="margin: 0.25rem 0 0 0; padding: 0.75rem 1rem; border-left: 3px solid var(--border-secondary); background: var(--bg-secondary); border-radius: 4px; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">
                                        ${data.dispute_description || 'No description provided.'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <!-- JUNIOR ANALYST FINDINGS -->
                        <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary); box-sizing: border-box; width: 100%;">
                            <h3 class="font-display" style="margin: 0 0 1rem 0; font-size: var(--text-base); color: var(--accent); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-user-graduate"></i> Junior Analyst Findings</h3>
                            <div style="display: flex; flex-direction: column; gap: 0.75rem; font-size: var(--text-sm);">
                                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;">
                                    <div><strong>Recommendation:</strong> <span style="font-weight: 600; color: var(--severity-high);">${juniorRec}</span></div>
                                    <div><strong>Confidence Level:</strong> <span>${juniorConfidence}</span></div>
                                </div>
                                <div style="margin-top: 0.25rem;">
                                    <strong>Checklist Results:</strong><br>
                                    <div style="margin-top: 0.25rem;">${checklistHtml}</div>
                                </div>
                                <div style="margin-top: 0.5rem;">
                                    <strong>Notes:</strong>
                                    <p style="margin: 0.25rem 0 0 0; padding: 0.75rem 1rem; background: var(--bg-secondary); border-radius: 4px; border: 1px solid var(--border-primary); white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word; line-height: 1.5;">
                                        ${juniorNotesText}
                                    </p>
                                </div>
                            </div>
                        </div>

                        ${backView !== 'sa_history' ? `
                        <!-- Override / Review Notes -->
                        <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary); box-sizing: border-box; width: 100%;">
                            <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">
                                Senior Review Justification & Notes (Editable)
                            </div>
                            <textarea id="senior-override-notes" rows="4" style="width: 100%; box-sizing: border-box; background: var(--bg-secondary); color: var(--text-primary); font-size: var(--text-sm); border-color: var(--border-primary); padding: 0.75rem; resize: vertical;" placeholder="Provide justification for confirming fraud, sending back to junior, or marking legitimate...">Escalation review for dispute ${data.dispute_id}. Junior Analyst recommended: ${juniorRec}.</textarea>
                        </div>

                        <!-- Senior Recommendations / Authorizations -->
                        <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary); box-sizing: border-box; width: 100%;">
                            <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">
                                Senior Analyst Recommendations & Authorizations (Required if Confirming Fraud)
                            </div>
                            <div style="display: flex; flex-direction: column; gap: 0.5rem; font-size: 13px;">
                                <label style="display: flex; align-items: center; gap: 8px;"><input type="checkbox" id="senior-auth-sar"> File Suspicious Activity Report (SAR)</label>
                                <label style="display: flex; align-items: center; gap: 8px;"><input type="checkbox" id="senior-auth-notify"> Enhanced KYC / Customer Verification</label>
                                <label style="display: flex; align-items: center; gap: 8px;"><input type="checkbox" id="senior-auth-freeze" checked> Request Account Freeze from Bank Ops</label>
                            </div>
                        </div>

                        <!-- Senior actions buttons -->
                        <div style="display: flex; gap: 1rem; flex-wrap: wrap;" id="action-buttons">
                            <button class="btn btn-primary" onclick="executeSeniorAction('${id}', 'CONFIRMED_FRAUD', false)">Confirm Fraud</button>
                            <button class="btn btn-outline" style="color: var(--severity-medium); border-color: var(--severity-medium);" onclick="executeSeniorAction('${id}', 'SEND_BACK_JUNIOR', false)">Send Back To Junior</button>
                            <button class="btn btn-outline" onclick="executeSeniorAction('${id}', 'APPROVED', true)">Mark Legitimate Transaction</button>
                        </div>
                        ` : `
                        <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary); box-sizing: border-box; width: 100%;">
                            <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem; color: green;">
                                <i class="fas fa-check-circle"></i> Review Completed
                            </div>
                            <p style="font-size: 14px; margin: 0; color: var(--text-primary);">
                                <strong>Decision:</strong> ${data.senior_decision ? data.senior_decision.replace(/_/g, ' ') : (data.state || 'COMPLETED')}<br>
                                <strong>Notes:</strong> ${data.senior_justification || data.review_notes || 'No notes available.'}
                            </p>
                        </div>
                        `}
                    </div>
                `;
                return;
            }
            
            let disputeContextHtml = '';
            if (data.dispute_id) {
                disputeContextHtml = `
                    <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-left: 4px solid var(--accent); background: var(--bg-secondary);">
                        <h3 class="font-display" style="margin: 0 0 1rem 0; font-size: var(--text-base); color: var(--accent);"><i class="fas fa-balance-scale"></i> Customer Dispute Context</h3>
                        <div style="display: flex; flex-direction: column; gap: 1rem; font-size: var(--text-sm);">
                            <div>
                                <h4 style="margin: 0 0 0.5rem 0; font-size: var(--text-sm); font-weight: 700; color: var(--text-primary);">Transaction Details</h4>
                                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; margin-bottom: 0.75rem;">
                                    <div><strong>Transaction ID:</strong> ${data.transaction_id || id}</div>
                                    <div><strong>Customer:</strong> ${data.customer_name || 'N/A'}</div>
                                    <div><strong>Amount:</strong> ₹${parseFloat(data.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                                </div>
                            </div>
                            <div style="border-top: 1px solid var(--border-primary); padding-top: 0.75rem;">
                                <h4 style="margin: 0 0 0.5rem 0; font-size: var(--text-sm); font-weight: 700; color: var(--text-primary);">Customer Dispute Report</h4>
                                <div><strong>Dispute Reason:</strong> ${data.dispute_reason || 'N/A'}</div>
                                <div style="margin-top: 0.5rem;">
                                    <strong>Customer Description:</strong>
                                    <blockquote style="margin: 0.25rem 0 0 0; padding: 0.5rem 1rem; border-left: 3px solid var(--border-primary); background: var(--bg-primary); font-style: italic;">
                                        "${data.dispute_description || 'No description provided.'}"
                                    </blockquote>
                                </div>
                            </div>
                            ${data.junior_recommendation || data.analyst_notes ? `
                            <div style="border-top: 1px solid var(--border-primary); padding-top: 0.75rem;">
                                <h4 style="margin: 0 0 0.5rem 0; font-size: var(--text-sm); font-weight: 700; color: var(--text-primary);">Junior Analyst Assessment</h4>
                                <div><strong>Recommendation:</strong> ${data.junior_recommendation ? data.junior_recommendation.replace(/_/g, ' ') : 'N/A'}</div>
                                <div><strong>Confidence Level:</strong> ${data.junior_confidence_level || 50}%</div>
                                <div><strong>Checklist Results:</strong> ${(data.junior_evidence_checklist || []).length > 0 ? data.junior_evidence_checklist.join(', ') : 'None'}</div>
                                <div style="margin-top: 0.5rem;">
                                    <strong>Junior Notes:</strong>
                                    <p style="margin: 0.25rem 0 0 0; padding: 0.5rem; background: var(--bg-primary); border-radius: 4px; font-family: monospace;">
                                        ${data.analyst_notes || 'No notes provided.'}
                                    </p>
                                </div>
                            </div>
                            ` : `
                            <div style="border-top: 1px solid var(--border-primary); padding-top: 0.75rem; font-style: italic; color: var(--text-muted);">
                                Note: This dispute was assigned directly by the Fraud Manager without Junior Analyst triaging.
                            </div>
                            `}
                        </div>
                    </div>
                `;
            }
            
            // Generate delta narrative comparing junior notes vs SHAP
            let deltaNarrative = '';
            const topFeatures = Object.keys(shap).slice(0, 3);
            if (topFeatures.length > 0) {
                deltaNarrative = `<strong>Delta Analysis:</strong> The junior's assessment should be weighed against the SHAP feature contributions. `;
                deltaNarrative += `The top risk drivers are: ${topFeatures.map(f => `${f.replace(/_/g, ' ')} (${Math.round(Math.abs(shap[f]) * 100)}%)`).join(', ')}. `;
                deltaNarrative += `If the junior's notes don't address these primary risk factors, consider overriding their decision.`;
            }
            
            // Generate pattern clustering context
            let patternContext = `<strong>Pattern Context:</strong> This case is tagged as "${primaryFlag}" with a risk score of ${riskScore}. `;
            patternContext += `Similar patterns in the dataset show a fraud rate of approximately ${riskScore > 70 ? '65%' : '15%'} for this flag type.`;
            
            container.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                    <div style="display: flex; align-items: baseline; gap: 1rem;">
                        <button class="btn btn-outline" style="padding: 6px 12px; font-size: 12px;" onclick="navigate('${backView}')"><i class="fas fa-arrow-left"></i> Back</button>
                        <h1 class="font-display font-data">${id}</h1>
                    </div>
                    ${StatusBadge(data.state || 'ESCALATED')}
                </div>
                
                ${disputeContextHtml}
                
                <!-- Pattern Intelligence Summary -->
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-left: 4px solid var(--accent);">
                    <h3 class="font-display" style="margin-bottom: 1rem; font-size: var(--text-base);">Pattern Clustering Summary</h3>
                    <p style="font-size: var(--text-sm); color: var(--text-muted); line-height: 1.6;">${patternContext}</p>
                </div>
                
                <!-- Junior Analyst Evidence Log -->
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                    <div style="font-weight: 600; font-family: var(--font-data); margin-bottom: 0.5rem; font-size: var(--text-sm); color: var(--accent);">
                        <i class="fas fa-user-graduate"></i> JUNIOR ANALYST EVIDENCE LOG
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
                        <div>
                            <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Recommendation</div>
                            <div style="font-weight: 600; font-size: 14px; color: ${data.junior_recommendation === 'APPROVE' ? 'green' : 'var(--severity-high)'};">
                                ${data.junior_recommendation ? data.junior_recommendation.replace(/_/g, ' ') : 'N/A'}
                            </div>
                        </div>
                        <div>
                            <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Confidence Level</div>
                            <div style="font-weight: 600; font-size: 14px;">${data.junior_confidence_level || 50}%</div>
                        </div>
                    </div>

                    <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem;">Evidence Verified</div>
                    <div style="font-size: 13px; color: var(--text-primary); margin-bottom: 1rem;">
                        ${(data.junior_evidence_checklist || []).length > 0 
                            ? data.junior_evidence_checklist.map(i => `<span style="display: inline-block; background: var(--bg-primary); padding: 2px 6px; border-radius: 4px; margin: 2px; border: 1px solid var(--border-primary);"><i class="fas fa-check" style="color: green; margin-right: 4px;"></i>${i.replace(/_/g, ' ')}</span>`).join('') 
                            : 'None recorded'}
                    </div>

                    <div class="badge medium" style="margin-bottom: 1rem; display: inline-block;">Delta Analysis</div>
                    <p style="font-size: var(--text-sm); color: var(--text-primary); line-height: 1.6;">${deltaNarrative}</p>
                </div>
                
                <!-- Junior Analyst Notes Section -->
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                    <div style="font-weight: 600; font-family: var(--font-data); margin-bottom: 1rem; font-size: var(--text-sm); color: var(--accent);">
                        <i class="fas fa-sticky-note"></i> Junior Analyst Assessment
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
                        <div>
                            <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Analyst Name</div>
                            <div style="font-weight: 600; font-size: 14px; color: var(--text-primary);">
                                ${data.analyst_name || 'N/A'}
                            </div>
                        </div>
                        <div>
                            <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Escalation Timestamp</div>
                            <div style="font-weight: 600; font-size: 14px; color: var(--text-primary);">
                                ${data.escalation_timestamp || 'N/A'}
                            </div>
                        </div>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
                        <div>
                            <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.5rem;">Evidence Verified</div>
                            <div style="font-size: var(--text-sm); color: var(--text-primary); line-height: 1.5;">
                                ${(data.junior_evidence_checklist && data.junior_evidence_checklist.length > 0)
                                    ? data.junior_evidence_checklist.map(item => {
                                        const labels = {
                                            "request_phone_call": "Request phone call to customer",
                                            "device_verified": "Confirmed device registration",
                                            "ip_validated": "Validated IP location",
                                            "velocity_checked": "Checked transaction velocity",
                                            "behavior_reviewed": "Reviewed payment behavior profile",
                                            "income_verified": "Verified income vs transaction amount"
                                        };
                                        return `<div style="margin-bottom: 0.25rem;">✓ ${labels[item] || item.replace(/_/g, ' ')}</div>`;
                                    }).join('')
                                    : '<div style="color: var(--text-muted); font-style: italic;">No evidence items selected.</div>'
                                }
                            </div>
                        </div>
                        <div>
                            <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.5rem;">Risk Factors Identified</div>
                            <div style="font-size: var(--text-sm); color: var(--text-primary); line-height: 1.5;">
                                ${(data.junior_risk_factors && data.junior_risk_factors.length > 0)
                                    ? data.junior_risk_factors.map(item => {
                                        const labels = {
                                            "new_device": "New device (< 30 days)",
                                            "failed_logins": "Failed login attempts",
                                            "ip_mismatch": "IP country mismatch",
                                            "foreign_request": "Foreign transaction request",
                                            "high_velocity": "Unusual transaction velocity",
                                            "high_amount": "High transaction amount for income level"
                                        };
                                        return `<div style="margin-bottom: 0.25rem;">✓ ${labels[item] || item.replace(/_/g, ' ')}</div>`;
                                    }).join('')
                                    : '<div style="color: var(--text-muted); font-style: italic;">No risk factors recorded.</div>'
                                }
                            </div>
                        </div>
                    </div>

                    <div style="margin-bottom: 1rem;">
                        <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem;">Confidence Level</div>
                        <div style="font-weight: 600; font-size: 14px; color: var(--text-primary);">
                            Confidence Level: ${data.junior_confidence_level || 50}%
                        </div>
                    </div>

                    <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem;">Justification Notes</div>
                    <p style="font-size: var(--text-sm); color: var(--text-primary); background: var(--bg-secondary); padding: 1rem; border-radius: var(--radius-sm); border-left: 3px solid var(--accent); margin-bottom: 0;">
                        ${data.analyst_notes || 'No notes provided.'}
                    </p>
                </div>
                
                ${data.senior_decision ? `
                <!-- Senior Analyst Decision Log -->
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                    <div style="font-weight: 600; font-family: var(--font-data); margin-bottom: 0.5rem; font-size: var(--text-sm); color: var(--severity-high);">
                        <i class="fas fa-user-shield"></i> SENIOR ANALYST DECISION LOG
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
                        <div>
                            <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Final Decision</div>
                            <div style="font-weight: 600; font-size: 14px; color: ${data.senior_decision === 'APPROVED' ? 'green' : 'var(--severity-high)'};">
                                ${data.senior_decision.replace(/_/g, ' ')}
                            </div>
                        </div>
                    </div>
                    <div style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem;">Justification Notes</div>
                    <p style="font-size: var(--text-sm); color: var(--text-primary); background: var(--bg-secondary); padding: 1rem; border-radius: var(--radius-sm); border-left: 3px solid var(--severity-high);">
                        ${data.senior_justification || 'No justification provided.'}
                    </p>
                </div>
                ` : ''}
                
                <!-- SHAP Feature Context -->
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                    <h3 class="font-display" style="margin-bottom: 1rem; font-size: var(--text-base);">SHAP Feature Context</h3>
                    <div style="font-size: var(--text-sm); display: flex; flex-direction: column; gap: 0.5rem;">
                        ${Object.keys(shap).slice(0,5).map(k => {
                            const weight = Math.round(Math.abs(shap[k]) * 100);
                            const direction = shap[k] > 0 ? '↑' : '↓';
                            return `
                                <div style="display: flex; justify-content: space-between; padding: 0.5rem; background: var(--bg-secondary); border-radius: var(--radius-sm);">
                                    <span>${k.replace(/_/g, ' ')}</span>
                                    <span class="font-data" style="color: ${shap[k] > 0 ? 'var(--severity-high)' : 'var(--severity-low)'};">
                                        ${direction} ${weight}%
                                    </span>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
                
                ${backView !== 'sa_history' ? `
                <!-- Customer Contact Log -->
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                    <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">
                        Customer Contact Log
                    </div>
                    <div style="display: flex; gap: 1rem; font-size: 13px;">
                        <label>Phone: <select id="senior-contact-phone" style="padding: 4px; border: 1px solid var(--border-primary);"><option value="none">Not attempted</option><option value="success">Success</option><option value="no_answer">No Answer</option><option value="invalid">Number Invalid</option></select></label>
                        <label>Email: <select id="senior-contact-email" style="padding: 4px; border: 1px solid var(--border-primary);"><option value="none">Not attempted</option><option value="delivered">Delivered</option><option value="bounced">Bounced</option></select></label>
                    </div>
                </div>

                <!-- Override Justification -->
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                    <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">
                        Override Justification (Editable)
                    </div>
                    <textarea id="senior-override-notes" rows="4" style="background: var(--bg-secondary); color: var(--text-primary); font-size: var(--text-sm); border-color: var(--border-primary); padding: 0.75rem;" placeholder="Provide justification for overriding or approving the junior's decision...">Escalation review: ${primaryFlag} pattern with risk score ${riskScore}. ${deltaNarrative}</textarea>
                </div>
                
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                    <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">
                        Senior Authorizations
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 0.5rem; font-size: 13px;">
                        <label><input type="checkbox" id="senior-auth-sar" ${juniorNotes.includes('SAR') ? 'checked' : ''}> Approve recommended SAR filing</label>
                        <label><input type="checkbox" id="senior-auth-notify"> Approve customer notification</label>
                        <label><input type="checkbox" id="senior-auth-freeze"> Request Account Freeze from Bank Ops</label>
                    </div>
                </div>

                <div style="display: flex; gap: 1rem;" id="action-buttons">
                    ${(window.currentInvestigatingCase && window.currentInvestigatingCase.dispute_id) ? `
                        <button class="btn btn-outline" onclick="executeSeniorAction('${id}', 'APPROVED', true)">Legitimate Transaction</button>
                        <button class="btn btn-primary" onclick="executeSeniorAction('${id}', 'CONFIRMED_FRAUD', false)">Confirm Fraud</button>
                        <button class="btn btn-outline" style="color: var(--severity-medium); border-color: var(--severity-medium);" onclick="executeSeniorAction('${id}', 'SEND_BACK_JUNIOR', false)">Send back to junior</button>
                    ` : `
                        <button class="btn btn-primary" onclick="executeSeniorAction('${id}', 'CONFIRMED_FRAUD', false)">Forward the decision to Fraud Manager</button>
                    `}
                </div>
                ` : `
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border: 1px solid var(--border-primary); background: var(--bg-secondary);">
                    <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem; color: green;">
                        <i class="fas fa-check-circle"></i> Review Completed
                    </div>
                    <p style="font-size: 14px; margin: 0; color: var(--text-primary);">
                        This case has been resolved and no further action can be taken.
                    </p>
                </div>
                `}
            `;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading escalation data: ${e.message}</div>`;
        });
}

window.executeRealAction = async function(txnId, action) {
    const btnContainer = document.getElementById('action-buttons');
    btnContainer.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
    
    try {
        await fetch('/api/transactions/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transaction_id: txnId, action: action, actor_role: currentUserProfile.role, notes: 'Actioned via UI' })
        });
        btnContainer.innerHTML = `<div style="color: var(--severity-low); font-weight: 600;">Case moved to ${action}</div>`;
        setTimeout(() => navigate(ROLE_CONFIGS[currentUserProfile.role].defaultView), 1500);
    } catch(e) {
        btnContainer.innerHTML = 'Error executing action.';
    }
};

window.executeSeniorAction = async function(txnId, action, approveJunior) {
    const btnContainer = document.getElementById('action-buttons');
    const notes = document.getElementById('senior-override-notes')?.value || '';
    
    const contactLog = {
        phone: document.getElementById('senior-contact-phone')?.value || 'none',
        email: document.getElementById('senior-contact-email')?.value || 'none'
    };

    const authorizations = {
        sar: document.getElementById('senior-auth-sar')?.checked || false,
        notify: document.getElementById('senior-auth-notify')?.checked || false,
        freeze: document.getElementById('senior-auth-freeze')?.checked || false
    };

    btnContainer.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
    
    try {
        await fetch('/api/transactions/senior_action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transaction_id: txnId, action: action, actor_role: currentUserProfile.role, notes: notes, contact_log: contactLog, authorizations: authorizations, actor_name: currentUserProfile.full_name })
        });
        btnContainer.innerHTML = `<div style="color: var(--severity-low); font-weight: 600;">Case resolved as ${action}</div>`;
        setTimeout(() => navigate(ROLE_CONFIGS[currentUserProfile.role].defaultView), 1500);
    } catch(e) {
        btnContainer.innerHTML = 'Error executing action.';
    }
};

window.toggleComplexity = function() {
    const explanations = document.querySelectorAll('.explanation-text');
    const isSimple = explanations[0]?.dataset.mode === 'simple';
    
    explanations.forEach(el => {
        if (isSimple) {
            el.innerHTML = el.dataset.complex;
            el.dataset.mode = 'complex';
        } else {
            el.innerHTML = el.dataset.simple;
            el.dataset.mode = 'simple';
        }
    });
};

window.explainLikeImNew = function() {
    console.log("Explain Like I'm New clicked");
    const transaction = window.currentlyLoadedTransaction;
    console.log("Transaction Data:", transaction);

    if (!transaction) {
        window.showExplainNewModal("<p style='font-style: italic; color: var(--text-muted);'>No transaction explanation available.</p>");
        return;
    }

    const name = transaction.customer_name || 'the customer';
    const amount = transaction.amount ? parseFloat(transaction.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '0.00';
    const payType = transaction.type || 'transfer';
    const score = transaction.risk_score || 0;
    const flag = transaction.primary_flag || 'Unusual Activity';

    const whatHappened = `A transfer of ₹${amount} was initiated via ${payType} by ${name}. The system automatically flagged this transfer because it has a risk score of ${score}/100 and triggered a "${flag}" alert.`;

    const shapRaw = transaction.feature_importances;
    let shap = {};
    if (shapRaw && typeof shapRaw === 'string') {
        try { shap = JSON.parse(shapRaw); } catch(e) {}
    } else if (shapRaw && typeof shapRaw === 'object') {
        shap = shapRaw;
    }

    let riskFactors = [];
    
    if (Object.keys(shap).length === 0) {
        if (transaction.failed_logins && transaction.failed_logins > 1) {
            riskFactors.push("There were multiple failed login attempts on this account before this transfer was made, which suggests someone might be trying to gain unauthorized access.");
        }
        if (transaction.device_age_days !== undefined && transaction.device_age_days < 7) {
            riskFactors.push(`The device used has only been registered for ${transaction.device_age_days} days, meaning this is a very new device for this customer.`);
        }
        if (transaction.ip_country_mismatch === '1' || transaction.ip_country_mismatch === 'Yes' || transaction.ip_country_mismatch === 'True' || transaction.ip_country_mismatch === true) {
            riskFactors.push("The location of the device used does not match the customer's registered home country.");
        }
    } else {
        Object.keys(shap).forEach(key => {
            const val = shap[key];
            if (Math.abs(val) > 0.01) {
                const k = key.toLowerCase();
                if (k.includes('velocity')) {
                    riskFactors.push("This customer made many transactions within a short period of time, which is unusual compared to normal customer behavior.");
                } else if (k.includes('similarity') || k.includes('name_email')) {
                    riskFactors.push("The email address does not closely match the customer's name, which can sometimes indicate suspicious account creation.");
                } else if (k.includes('failed_login') || k.includes('login_attempt')) {
                    riskFactors.push("There were multiple failed login attempts on the account recently, indicating a possible unauthorized login attempt.");
                } else if (k.includes('device_age') || k.includes('device_session')) {
                    riskFactors.push(`The transfer was initiated from a new device that was registered very recently.`);
                } else if (k.includes('country_mismatch') || k.includes('ip_mismatch') || k.includes('location')) {
                    riskFactors.push("The transfer was requested from a location or network different from where the customer usually logs in.");
                } else if (k.includes('amount') || k.includes('limit')) {
                    riskFactors.push(`The amount of ₹${amount} is much higher than the customer's typical transaction size.`);
                } else if (k.includes('foreign') || k.includes('intl')) {
                    riskFactors.push("This is an international transfer requested from outside the customer's typical geographic region.");
                } else if (k.includes('channel') || k.includes('payment_type')) {
                    riskFactors.push("The payment method chosen is less common or has higher risk association for this customer.");
                } else if (k.includes('age') || k.includes('new_user')) {
                    riskFactors.push("The customer's account itself is relatively new, which typically requires closer observation.");
                }
            }
        });
    }

    riskFactors = [...new Set(riskFactors)];

    if (riskFactors.length === 0) {
        riskFactors.push("The automated engine detected transaction patterns that deviate from normal customer behavior, which triggered a general review alert.");
    }

    const verifyItems = [];
    if (transaction.failed_logins && transaction.failed_logins > 0) {
        verifyItems.push("Ask the customer if they recently had trouble logging in, or if those attempts were made by someone else.");
    }
    if (transaction.device_age_days !== undefined && transaction.device_age_days < 10) {
        verifyItems.push("Verify if the customer recently upgraded their device or logged in from a new phone/browser.");
    }
    if (transaction.ip_country_mismatch === '1' || transaction.ip_country_mismatch === 'Yes' || transaction.ip_country_mismatch === 'True' || transaction.ip_country_mismatch === true) {
        verifyItems.push("Confirm with the customer if they are currently traveling or using a VPN.");
    }
    if (verifyItems.length === 0) {
        verifyItems.push("Confirm that the customer intended to make this transfer and recognizes the beneficiary details.");
        verifyItems.push("Check if the customer's recent device and location match their usual history.");
    }

    let nextStep = "Call the customer directly to confirm the transaction details and verify their identity. If confirmed legitimate, approve the transaction. If suspicious, escalate to a Senior Analyst.";
    if (score >= 70) {
        nextStep = "Due to the high risk score, verify the details carefully. If you suspect account takeover, escalate this case immediately to a Senior Analyst and recommend placing a temporary hold on the account.";
    }

    window.showExplainNewModal(`
        <div style="font-family: var(--font-body); color: var(--text-primary); text-align: left;">
            <div style="margin-bottom: 1.5rem;">
                <h3 style="font-size: var(--text-base); font-weight: 600; color: var(--accent); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;">What happened?</h3>
                <p style="font-size: var(--text-sm); line-height: 1.6; color: var(--text-secondary); margin: 0;">${whatHappened}</p>
            </div>
            
            <div style="margin-bottom: 1.5rem;">
                <h3 style="font-size: var(--text-base); font-weight: 600; color: var(--accent); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;">Why was it flagged?</h3>
                <ul style="font-size: var(--text-sm); line-height: 1.6; color: var(--text-secondary); padding-left: 1.25rem; margin: 0; display: flex; flex-direction: column; gap: 8px;">
                    ${riskFactors.map(factor => `<li>${factor}</li>`).join('')}
                </ul>
            </div>
            
            <div style="margin-bottom: 1.5rem;">
                <h3 style="font-size: var(--text-base); font-weight: 600; color: var(--accent); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;">What you should verify:</h3>
                <ul style="font-size: var(--text-sm); line-height: 1.6; color: var(--text-secondary); padding-left: 1.25rem; margin: 0; display: flex; flex-direction: column; gap: 8px;">
                    ${verifyItems.map(item => `<li>${item}</li>`).join('')}
                </ul>
            </div>
            
            <div>
                <h3 style="font-size: var(--text-base); font-weight: 600; color: var(--accent); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;">Recommended next step:</h3>
                <p style="font-size: var(--text-sm); line-height: 1.6; color: var(--text-secondary); margin: 0; padding: 0.75rem 1rem; background: var(--bg-secondary); border-left: 4px solid var(--accent); border-radius: 0 var(--radius-md) var(--radius-md) 0;">${nextStep}</p>
            </div>
        </div>
    `, transaction.id || transaction.transaction_id);
};

window.showExplainNewModal = function(contentHtml, txnId) {
    let modal = document.getElementById('explain-new-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'explain-new-modal';
        modal.className = 'modal-overlay';
        modal.style.cssText = `
            position: fixed;
            top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(17, 24, 39, 0.6);
            backdrop-filter: blur(4px);
            display: flex; align-items: center; justify-content: center;
            z-index: 10000;
        `;
        document.body.appendChild(modal);
    }
    modal.style.display = 'flex';

    modal.innerHTML = `
        <div class="surface" style="width: 95%; max-width: 600px; max-height: 90vh; overflow-y: auto; padding: 2rem; border-radius: var(--radius-lg); position: relative; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); background: white; border: 1px solid var(--border-primary);">
            <button onclick="window.closeExplainNewModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted); transition: color 0.2s;" onmouseover="this.style.color='var(--severity-high)'" onmouseout="this.style.color='var(--text-muted)'"><i class="fas fa-times"></i></button>
            
            <h2 class="font-display" style="margin-bottom: 1.5rem; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem; color: var(--text-primary);">
                <i class="fas fa-graduation-cap" style="color: var(--accent);"></i> Explain Like I'm New ${txnId ? `— ${txnId}` : ''}
            </h2>
            
            <div style="margin-top: 1rem;">
                ${contentHtml}
            </div>
            
            <div style="margin-top: 2rem; display: flex; justify-content: flex-end; border-top: 1px solid var(--border-primary); padding-top: 1rem;">
                <button onclick="window.closeExplainNewModal()" class="btn btn-primary" style="padding: 8px 20px; font-size: var(--text-sm);">Got it</button>
            </div>
        </div>
    `;
};

window.closeExplainNewModal = function() {
    const modal = document.getElementById('explain-new-modal');
    if (modal) modal.style.display = 'none';
};

window.askSenior = function() {
    const input = document.getElementById('senior-question');
    const question = input.value.trim();
    const commentsContainer = document.getElementById('senior-comments');
    
    if (!question) return;
    
    // Add user question
    const userComment = document.createElement('div');
    userComment.style.cssText = 'background: var(--accent-light); padding: 0.75rem; border-radius: var(--radius-md); align-self: flex-start; max-width: 90%;';
    userComment.innerHTML = `<strong>You:</strong> ${question}`;
    commentsContainer.appendChild(userComment);
    
    // Simulate senior response
    setTimeout(() => {
        const seniorResponse = document.createElement('div');
        seniorResponse.style.cssText = 'background: var(--bg-secondary); padding: 0.75rem; border-radius: var(--radius-md); align-self: flex-start; max-width: 90%; border-left: 3px solid var(--accent);';
        seniorResponse.innerHTML = `<strong>Senior Analyst:</strong> Based on the SHAP features, I'd recommend checking the customer's historical behavior for this pattern. The velocity metrics are elevated - verify if this matches their normal transaction patterns before escalating.`;
        commentsContainer.appendChild(seniorResponse);
        commentsContainer.scrollTop = commentsContainer.scrollHeight;
    }, 1000);
    
    input.value = '';
    commentsContainer.scrollTop = commentsContainer.scrollHeight;
};

// ==========================================
// 7. VIEWS: DISPUTES & TRAINING
// ==========================================
function renderDisputesQueueView(container, title) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading dispute management...</p></div>`;
    
    fetch(`/api/disputes/queue?role=${currentUserProfile.role}&username=${encodeURIComponent(currentUserProfile.full_name)}`)
        .then(r => r.json())
        .then(data => {
            if (data.status !== 'success' || !data.data || data.data.length === 0) {
                container.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                        <h1 class="font-display">${title}</h1>
                    </div>
                    <div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">
                        <i class="fas fa-balance-scale" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                        <p>No disputes in the queue.</p>
                    </div>
                `;
                return;
            }

            const renderTable = (disputesList) => {
                if (disputesList.length === 0) {
                    return `<div style="padding: 1.5rem; text-align: center; color: var(--text-muted);">No disputes in this category.</div>`;
                }
                const rowsHtml = disputesList.map(d => {
                    const isUnassigned = d.status === 'Unassigned';
                    const isForwarded = d.status === 'Pending_Senior_Review';
                    const showClaimButton = currentUserProfile.role === 'junior_analyst' && isUnassigned;
                    const investigateBtn = `<button class="btn btn-outline" style="margin-left: 0.5rem;" onclick="investigateDispute('${d.dispute_id}', '${d.transaction_id}')">Investigate</button>`;
                    
                    const fmActions = `
                        <button onclick="openDetailsModal('${d.transaction_id}')" class="btn btn-outline" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px;"><i class="fas fa-list"></i> Details</button>
                        <button onclick="openExplainModal('${d.transaction_id}')" class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px; margin-left: 0.5rem;"><i class="fas fa-brain"></i> Explain</button>
                        <button onclick="renderDisputeResolutionForm('${d.transaction_id}', true)" class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px; margin-left: 0.5rem;"><i class="fas fa-check"></i> Resolve</button>
                    `;
                    
                    const formattedAmount = "₹" + d.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    
                    let actionsHtml = '';
                    if (currentUserProfile.role === 'junior_analyst') {
                        actionsHtml = `
                            ${showClaimButton ? `<button class="btn btn-primary" onclick="claimDispute('${d.dispute_id}')">Claim Dispute</button>` : ''}
                            ${!isUnassigned && !isForwarded && d.assigned_to === currentUserProfile.full_name ? investigateBtn : ''}
                        `;
                    } else if (currentUserProfile.role === 'fraud_manager') {
                        actionsHtml = `
                            <button onclick="openDetailsModal('${d.transaction_id}')" class="btn btn-outline" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px;"><i class="fas fa-list"></i> Details</button>
                            <button onclick="openExplainModal('${d.transaction_id}')" class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px; margin-left: 0.5rem;"><i class="fas fa-brain"></i> Explain</button>
                            ${isUnassigned ? `<button onclick="openAssignDisputeModal('${d.dispute_id}')" class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px; margin-left: 0.5rem;"><i class="fas fa-user-plus"></i> Assign</button>` : ''}
                        `;
                    } else if (currentUserProfile.role === 'senior_analyst') {
                        actionsHtml = `
                            <button onclick="openDetailsModal('${d.transaction_id}')" class="btn btn-outline" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px;"><i class="fas fa-list"></i> Details</button>
                            <button onclick="openExplainModal('${d.transaction_id}')" class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px; margin-left: 0.5rem;"><i class="fas fa-brain"></i> Explain</button>
                            ${isForwarded ? `<button onclick="investigateDispute('${d.dispute_id}', '${d.transaction_id}')" class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); border-radius: 4px; margin-left: 0.5rem;"><i class="fas fa-microscope"></i> Investigate</button>` : ''}
                        `;
                    } else {
                        actionsHtml = fmActions;
                    }
                    
                    // Display status based on dispute status
                    let statusDisplay = d.status;
                    if (d.status === 'Pending_Senior_Review') {
                        statusDisplay = 'Forwarded to Senior Analyst';
                    }
                    
                    return `
                        <tr>
                            <td class="font-data">${d.dispute_id}</td>
                            <td class="font-data">${d.transaction_id}</td>
                            <td>${d.customer_name}</td>
                            <td class="font-data">${formattedAmount}</td>
                            <td><span class="badge ${d.risk_score > 70 ? 'high' : (d.risk_score > 40 ? 'medium' : 'low')}">${d.risk_score}</span></td>
                            <td>${d.reason}</td>
                            <td>${statusDisplay}</td>
                            <td style="text-align: right;">${actionsHtml}</td>
                        </tr>
                    `;
                }).join('');

                return `
                    <div style="overflow-x: auto;">
                        <table class="data-table" style="width: 100%; border-collapse: collapse; border: none; margin: 0;">
                            <thead><tr><th>Dispute ID</th><th>Transaction ID</th><th>Customer</th><th>Amount</th><th>Score</th><th>State</th><th>Status</th><th>Actions</th></tr></thead>
                            <tbody>${rowsHtml}</tbody>
                        </table>
                    </div>
                `;
            };

            let contentHtml = `<h1 class="font-display" style="margin-bottom: 2rem;">${title}</h1>`;

            if (currentUserProfile.role === 'junior_analyst') {
                const filter = window.currentJaDisputeFilter || 'UNASSIGNED';
                
                const unassigned = data.data.filter(d => d.status === 'Unassigned');
                const myAssigned = data.data.filter(d => d.assigned_to === currentUserProfile.full_name || d.assigned_to === 'Junior Analyst');
                
                let activeData = filter === 'UNASSIGNED' ? unassigned : myAssigned;
                let activeTitle = filter === 'UNASSIGNED' ? '🌎 Global Pool (Unassigned)' : '👤 My Assigned Disputes';
                
                contentHtml = `
                    <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                        <h1 class="font-display" style="margin: 0;">${title}</h1>
                    </div>
                    <div style="display: flex; align-items: center; justify-content: flex-start; gap: 0.75rem; margin-bottom: 2rem;">
                        <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentJaDisputeFilter = 'UNASSIGNED'; renderDisputesQueueView(document.getElementById('main-content'), '${title}');" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'UNASSIGNED' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}">🌎 Global Pool (Unassigned)</button>
                        <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentJaDisputeFilter = 'ASSIGNED'; renderDisputesQueueView(document.getElementById('main-content'), '${title}');" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'ASSIGNED' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}">👤 My Assigned Disputes</button>
                    </div>
                    
                    <div class="surface" style="padding: 0; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); overflow: hidden;">
                        <div style="padding: 1.25rem 1.5rem; border-bottom: 1px solid var(--border-primary); background: var(--bg-secondary);">
                            <h3 style="font-weight: 600; font-size: var(--text-base); margin: 0;">${activeTitle}</h3>
                        </div>
                        ${renderTable(activeData)}
                    </div>
                `;
            } else {
                // Fraud Manager view
                const filter = window.currentFmDisputeFilter || 'ALL_TASKS';
                
                const unassigned = data.data.filter(d => d.status === 'Unassigned');
                const assigned = data.data.filter(d => d.status === 'Assigned' || d.status === 'Under Review');
                const seniorConfirmed = data.data.filter(d => d.status === 'CONFIRMED_FRAUD');
                const closed = data.data.filter(d => d.status === 'Resolved' || d.status === 'Rejected' || d.status === 'RESOLVED');
                
                let activeData = data.data;
                let activeTitle = 'All Tasks';
                if (filter === 'PENDING_TRIAGE') {
                    activeData = unassigned;
                    activeTitle = 'Pending Triage';
                } else if (filter === 'CLAIMED') {
                    activeData = assigned;
                    activeTitle = 'Claimed / Under Review';
                } else if (filter === 'SENIOR_CONFIRMED') {
                    activeData = seniorConfirmed;
                    activeTitle = 'Senior Confirmed Cases';
                } else if (filter === 'CLOSED') {
                    activeData = closed;
                    activeTitle = 'Closed';
                }
                
                contentHtml = `
                    <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                        <h1 class="font-display" style="margin: 0;">${title}</h1>
                    </div>
                    <div style="display: flex; align-items: center; justify-content: flex-start; gap: 0.75rem; margin-bottom: 2rem;">
                        <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentFmDisputeFilter = 'ALL_TASKS'; renderDisputesQueueView(document.getElementById('main-content'), '${title}');" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'ALL_TASKS' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}"><i class="fas fa-layer-group"></i> All Tasks</button>
                        <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentFmDisputeFilter = 'PENDING_TRIAGE'; renderDisputesQueueView(document.getElementById('main-content'), '${title}');" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'PENDING_TRIAGE' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}"><i class="fas fa-inbox"></i> Pending Triage</button>
                        <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentFmDisputeFilter = 'CLAIMED'; renderDisputesQueueView(document.getElementById('main-content'), '${title}');" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'CLAIMED' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}"><i class="fas fa-search"></i> Claimed / Under Review</button>
                        <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentFmDisputeFilter = 'SENIOR_CONFIRMED'; renderDisputesQueueView(document.getElementById('main-content'), '${title}');" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'SENIOR_CONFIRMED' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}"><i class="fas fa-user-shield"></i> Senior Confirmed Cases</button>
                        <button onmouseover="this.style.opacity='0.8'" onmouseout="this.style.opacity='1'" onclick="window.currentFmDisputeFilter = 'CLOSED'; renderDisputesQueueView(document.getElementById('main-content'), '${title}');" style="padding: 0.5rem 1.25rem; font-size: var(--text-sm); font-weight: 500; border-radius: 9999px; border: 1px solid; cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); display: flex; align-items: center; gap: 0.5rem; ${filter === 'CLOSED' ? 'background: var(--accent); color: white; border-color: var(--accent); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);' : 'background: white; color: var(--text-secondary); border-color: var(--border-primary);'}"><i class="fas fa-check-circle"></i> Closed</button>
                    </div>
                    
                    <div class="surface" style="padding: 0; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); overflow: hidden;">
                        <div style="padding: 1.25rem 1.5rem; border-bottom: 1px solid var(--border-primary); background: var(--bg-secondary);">
                            <h3 style="font-weight: 600; font-size: var(--text-base); margin: 0;">${activeTitle}</h3>
                        </div>
                        ${renderTable(activeData)}
                    </div>
                `;
            }

            container.innerHTML = contentHtml;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading disputes: ${e.message}</div>`;
        });
}

window.claimDispute = function(disputeId) {
    fetch('/api/disputes/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dispute_id: disputeId, analyst_name: currentUserProfile.full_name })
    })
    .then(r => r.json())
    .then(data => {
        if (data.status === 'success') {
            if (currentUserProfile.role === 'junior_analyst') {
                navigate('ja_disputes');
            } else {
                navigate('fm_disputes');
            }
        } else {
            alert("Error claiming dispute");
        }
    });
};

function renderDisputeResolutionView(container, isSenior = false) {
    renderDisputesQueueView(container, isSenior ? 'Dispute Escalations' : 'Dispute Resolution');
}

function renderTrainingModeView(container) {
    container.innerHTML = `
        <h1 class="font-display" style="margin-bottom: 2rem;">Training Mode</h1>
        <div style="margin-bottom: 2rem; display: flex; gap: 1rem; align-items: center;">
            <div style="flex: 1;">
                <p class="text-muted">Study past reviewed transactions to improve your fraud detection skills. Practice by making your own decision before revealing the actual outcome.</p>
            </div>
            <button class="btn btn-primary" onclick="loadTrainingCases()">Load New Cases</button>
        </div>
        <div id="training-cases-container">
            <div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading training cases...</p></div>
        </div>
    `;
    loadTrainingCases();
}

window.loadTrainingCases = async function() {
    const container = document.getElementById('training-cases-container');
    container.innerHTML = '<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading training cases...</p></div>';
    
    try {
        const res = await fetch('/api/transactions');
        const data = await res.json();
        
        // Filter for reviewed transactions (not Under Review)
        const reviewedTxns = data.filter(txn => 
            txn.review_status && 
            txn.review_status !== 'Under Review' &&
            txn.review_status !== 'Pending' &&
            txn.reviewed_by
        ).slice(0, 10);
        
        if (reviewedTxns.length === 0) {
            container.innerHTML = `
                <div class="surface" style="padding: 2rem; text-align: center;">
                    <i class="fas fa-graduation-cap fa-3x" style="color: var(--accent); margin-bottom: 1rem;"></i>
                    <h3>No Training Cases Available</h3>
                    <p class="text-muted">No reviewed transactions found for training. Complete some investigations first.</p>
                </div>
            `;
            return;
        }
        
        container.innerHTML = reviewedTxns.map((txn, index) => {
            const isFraud = txn.is_fraud === 1 || txn.is_fraud === true;
            const decisionCorrect = (isFraud && txn.review_status === 'Declined') || 
                                   (!isFraud && txn.review_status === 'Approved');
            
            return `
                <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem; border-left: 4px solid ${decisionCorrect ? 'var(--success)' : 'var(--error)'};">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem;">
                        <div>
                            <h4 style="margin: 0; font-size: var(--text-base);">Case Study #${index + 1}: ${txn.transaction_id}</h4>
                            <p class="text-muted" style="margin: 0.25rem 0 0; font-size: 11px;">
                                Reviewed by: ${txn.reviewed_by} | ${txn.date_of_review || 'Date not recorded'}
                            </p>
                        </div>
                        <div style="text-align: right;">
                            <span class="badge" style="background: ${decisionCorrect ? 'var(--success)' : 'var(--error)'}; color: white;">
                                ${decisionCorrect ? '✓ Correct Decision' : '✗ Incorrect Decision'}
                            </span>
                            <div style="margin-top: 0.5rem; font-size: 11px; color: var(--text-muted);">
                                ML Score: ${txn.risk_score}/100 | Actual: ${isFraud ? 'Fraud' : 'Legitimate'}
                            </div>
                        </div>
                    </div>
                    
                    <div id="case-details-${index}" style="display: none; margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--border-primary);">
                        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1rem;">
                            <div>
                                <label style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Customer</label>
                                <div style="font-size: var(--text-sm);">${txn.customer_name || 'Unknown'}</div>
                            </div>
                            <div>
                                <label style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Amount</label>
                                <div style="font-size: var(--text-sm); font-weight: 600; color: var(--text-primary);">₹${parseFloat(txn.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                            </div>
                            <div>
                                <label style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Payment Type</label>
                                <div style="font-size: var(--text-sm);">${txn.type || 'Unknown'}</div>
                            </div>
                            <div>
                                <label style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Primary Flag</label>
                                <div style="font-size: var(--text-sm);">${txn.primary_flag || 'None'}</div>
                            </div>
                            <div>
                                <label style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Device Age</label>
                                <div style="font-size: var(--text-sm);">${txn.device_age_days || 0} days</div>
                            </div>
                            <div>
                                <label style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Failed Logins</label>
                                <div style="font-size: var(--text-sm);">${txn.failed_logins || 0} attempts</div>
                            </div>
                        </div>
                        
                        <div style="margin-bottom: 1.5rem; padding: 1rem; background: var(--bg-secondary); border-radius: var(--radius-md);">
                            <label style="font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Top Risk Factors</label>
                            <div style="font-size: var(--text-sm); margin-top: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem;">
                                ${(() => {
                                    try {
                                        if (txn.feature_importances) {
                                            const featImp = typeof txn.feature_importances === 'string' 
                                                ? JSON.parse(txn.feature_importances) 
                                                : txn.feature_importances;
                                            
                                            const entries = Object.entries(featImp);
                                            if (entries.length === 0) return '<div style="color: var(--text-muted);">No specific risk factor data available.</div>';
                                            
                                            const totalImpact = Object.values(featImp).reduce((a,b) => a + Math.abs(b), 0) || 1;
                                            
                                            return entries
                                                .slice(0, 3)
                                                .map(([k, v]) => {
                                                    const weight = Math.round((Math.abs(v) / totalImpact) * 100);
                                                    return `
                                                    <div style="display: flex; align-items: center; justify-content: space-between;">
                                                        <span style="text-transform: capitalize; font-size: 13px;">${k.replace(/_/g, ' ')}</span>
                                                        <div style="display: flex; align-items: center; gap: 8px; width: 60%;">
                                                            <div style="flex: 1; height: 6px; background: #E5E7EB; border-radius: 3px; overflow: hidden;">
                                                                <div style="height: 100%; width: ${weight}%; background: var(--severity-high);"></div>
                                                            </div>
                                                            <span style="font-size: 12px; font-weight: 600; color: var(--severity-high); width: 35px; text-align: right;">${weight}%</span>
                                                        </div>
                                                    </div>`;
                                                })
                                                .join('');
                                        }
                                        return '<div style="color: var(--text-muted);">No risk factor data available.</div>';
                                    } catch (e) {
                                        return '<div style="color: var(--text-muted);">No risk factor data available.</div>';
                                    }
                                })()}
                            </div>
                        </div>
                        
                        <div style="background: var(--bg-secondary); padding: 1rem; border-radius: var(--radius-md);">
                            <label style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Analyst Decision</label>
                            <div style="font-size: var(--text-sm); margin-top: 0.5rem;">
                                <strong>${txn.review_status}</strong>
                            </div>
                            ${!decisionCorrect ? `
                                <div style="margin-top: 0.5rem; padding: 0.5rem; background: #FEE2E2; border-radius: var(--radius-sm); font-size: 11px; color: #EF4444;">
                                    ⚠️ Learning Point: This case was ${isFraud ? 'actually fraudulent' : 'legitimate'}, but was marked as ${txn.review_status}. Review the risk factors above to improve detection accuracy.
                                </div>
                            ` : `
                                <div style="margin-top: 0.5rem; padding: 0.5rem; background: #DCFCE7; border-radius: var(--radius-sm); font-size: 11px; color: #16A34A;">
                                    ✓ Good decision! The ML model and analyst agreed on this case.
                                </div>
                            `}
                        </div>

                        ${(txn.review_notes || txn.analyst_notes || txn.notes) ? `
                        <div style="margin-top: 1rem; padding: 1rem; background: #E0F2FE; border-radius: var(--radius-md); border-left: 3px solid var(--accent);">
                            <label style="font-size: 11px; font-weight: 600; color: var(--accent); text-transform: uppercase;">Junior Analyst Notes</label>
                            <div style="font-size: var(--text-sm); margin-top: 0.5rem; color: var(--text-primary); white-space: pre-wrap;">${txn.review_notes || txn.analyst_notes || txn.notes}</div>
                        </div>
                        ` : ''}

                        ${txn.senior_notes ? `
                        <div style="margin-top: 1rem; padding: 1rem; background: #FEF3C7; border-radius: var(--radius-md); border-left: 3px solid #F59E0B;">
                            <label style="font-size: 11px; font-weight: 600; color: #D97706; text-transform: uppercase;">Senior Analyst Notes</label>
                            <div style="font-size: var(--text-sm); margin-top: 0.5rem; color: var(--text-primary); white-space: pre-wrap;">${txn.senior_notes}</div>
                            ${txn.senior_name ? `<div style="margin-top: 0.5rem; font-size: 11px; color: var(--text-muted);">— ${txn.senior_name}</div>` : ''}
                        </div>
                        ` : ''}
                    </div>
                    
                    <button class="btn btn-outline" style="margin-top: 1rem; width: 100%;" onclick="toggleCaseDetails(${index})">
                        <span id="case-btn-${index}">Show Case Details</span>
                    </button>
                </div>
            `;
        }).join('');
        
    } catch (e) {
        container.innerHTML = `
            <div class="surface" style="padding: 2rem; text-align: center;">
                <i class="fas fa-exclamation-triangle fa-2x" style="color: var(--error); margin-bottom: 1rem;"></i>
                <h3>Error Loading Training Cases</h3>
                <p class="text-muted">${e.message}</p>
            </div>
        `;
    }
};

window.toggleCaseDetails = function(index) {
    const details = document.getElementById(`case-details-${index}`);
    const btn = document.getElementById(`case-btn-${index}`);
    
    if (details.style.display === 'none') {
        details.style.display = 'block';
        btn.textContent = 'Hide Case Details';
    } else {
        details.style.display = 'none';
        btn.textContent = 'Show Case Details';
    }
};

// ==========================================
// 8. VIEWS: BANK OPS
// ==========================================

function renderBankOpsPatternView(container) {
    container.innerHTML = `
        <div class="dashboard-container" style="padding: 1rem; max-width: 1500px; margin: 0 auto; display: flex; flex-direction: column; gap: 2rem;">
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem;">
                <div style="background: var(--bg-card); border-radius: 12px; padding: 1.5rem; box-shadow: var(--shadow-sm); border-top: 4px solid var(--primary-blue);">
                    <div style="font-size: 0.8rem; text-transform: uppercase; font-weight: 700; color: var(--text-muted);">Active Patterns</div>
                    <div style="font-size: 2.2rem; font-family: var(--font-headings); font-weight: 700; color: var(--navbar-footer); line-height: 1;" id="m-active-patterns">0</div>
                </div>
                <div style="background: var(--bg-card); border-radius: 12px; padding: 1.5rem; box-shadow: var(--shadow-sm); border-top: 4px solid var(--primary-blue);">
                    <div style="font-size: 0.8rem; text-transform: uppercase; font-weight: 700; color: var(--text-muted);">Actions Executed Today</div>
                    <div style="font-size: 2.2rem; font-family: var(--font-headings); font-weight: 700; color: var(--navbar-footer); line-height: 1;" id="m-actions-today">0</div>
                </div>
                <div style="background: var(--bg-card); border-radius: 12px; padding: 1.5rem; box-shadow: var(--shadow-sm); border-top: 4px solid var(--primary-blue);">
                    <div style="font-size: 0.8rem; text-transform: uppercase; font-weight: 700; color: var(--text-muted);">SARs Filed</div>
                    <div style="font-size: 2.2rem; font-family: var(--font-headings); font-weight: 700; color: var(--navbar-footer); line-height: 1;" id="m-sars-filed">0</div>
                </div>
                <div style="background: var(--bg-card); border-radius: 12px; padding: 1.5rem; box-shadow: var(--shadow-sm); border-top: 4px solid var(--primary-blue);">
                    <div style="font-size: 0.8rem; text-transform: uppercase; font-weight: 700; color: var(--text-muted);">Accounts Frozen</div>
                    <div style="font-size: 2.2rem; font-family: var(--font-headings); font-weight: 700; color: var(--navbar-footer); line-height: 1;" id="m-accounts-frozen">0</div>
                </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
                <div style="background: var(--bg-card); border-radius: 16px; padding: 2.5rem; box-shadow: var(--shadow-sm); border: 1px solid var(--border-color);">
                    <h3 style="font-size: 1.3rem; margin-bottom: 1rem; border-bottom: 1px solid var(--border-color); padding-bottom: 0.5rem; color: var(--primary-blue);"><i class="fas fa-list"></i> Detected Patterns</h3>
                    <div id="pattern-list" style="display: flex; flex-direction: column; gap: 1rem;">
                        <p style="color: var(--text-muted);">Loading patterns...</p>
                    </div>
                </div>
                <div style="background: var(--bg-card); border-radius: 16px; padding: 2.5rem; box-shadow: var(--shadow-sm); border: 1px solid var(--border-color);">
                    <h3 style="font-size: 1.3rem; margin-bottom: 1rem; border-bottom: 1px solid var(--border-color); padding-bottom: 0.5rem; color: var(--primary-blue);"><i class="fas fa-university"></i> Banking Operations</h3>
                    <p style="font-size: 0.9rem; color: var(--text-muted); margin-bottom: 1rem;">Execute executive actions for the selected pattern. These will log to the audit trails and Core Banking systems.</p>
                    
                    <div id="action-buttons-bo" style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; opacity: 0.5; pointer-events: none;">
                        <button class="btn btn-outline" onclick="window.boSimulateAction('Send SMS')"><i class="fas fa-comment-sms"></i> Send SMS Warning</button>
                        <button class="btn btn-outline" onclick="window.boSimulateAction('Send Email')"><i class="fas fa-envelope"></i> Send Email Alert</button>
                        <button class="btn btn-primary" style="background: var(--severity-high); color: white;" onclick="window.boSimulateAction('Freeze Accounts')"><i class="fas fa-snowflake"></i> Freeze Accounts</button>
                        <button class="btn btn-primary" style="background: var(--severity-high); color: white;" onclick="window.boSimulateAction('File SAR')"><i class="fas fa-file-contract"></i> File SAR</button>
                        <button class="btn btn-primary" onclick="window.boSimulateAction('Enhanced KYC')"><i class="fas fa-user-check"></i> Enhanced KYC</button>
                        <button class="btn btn-primary" onclick="window.boSimulateAction('Escalate to FIU')"><i class="fas fa-shield-alt"></i> Escalate to FIU</button>
                    </div>

                    <div style="margin-top: 2rem;">
                        <h4 style="font-size: 1rem; margin-bottom: 0.5rem; color: var(--primary-blue);">Recent Actions</h4>
                        <div id="action-log" style="font-size: 0.85rem; color: var(--text-muted);">
                            <p style="font-style: italic;">No actions executed yet.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    window.boActionLog = window.boActionLog || [];
    window.boCurrentPatterns = [];
    window.boSelectedPatternId = null;

    window.boInitPatterns = async function() {
        try {
            const res = await fetch('/api/patterns');
            window.boCurrentPatterns = await res.json();
            window.boRenderPatternList();
            window.boUpdateMetrics();
        } catch (err) {
            console.error("Failed to load patterns", err);
        }
    };

    window.boRenderPatternList = function() {
        const list = document.getElementById('pattern-list');
        if (!list) return;
        list.innerHTML = '';
        
        window.boCurrentPatterns.forEach(p => {
            const div = document.createElement('div');
            const isActive = p.pattern_id === window.boSelectedPatternId;
            div.style.cssText = `background: var(--bg-dark); border: 1px solid ${isActive ? 'var(--primary-blue)' : 'var(--border-color)'}; padding: 1rem; border-radius: 8px; cursor: pointer; transition: 0.2s; box-shadow: ${isActive ? 'var(--shadow-sm)' : 'none'};`;
            div.onclick = () => {
                window.boSelectedPatternId = p.pattern_id;
                window.boRenderPatternList();
                const actionsGrid = document.getElementById('action-buttons-bo');
                if (actionsGrid) {
                    actionsGrid.style.opacity = '1';
                    actionsGrid.style.pointerEvents = 'auto';
                }
            };
            div.innerHTML = `
                <h4 style="color: var(--severity-high); margin-bottom: 0.25rem;">${p.pattern_name}</h4>
                <div style="display: flex; gap: 1rem; font-size: 0.85rem; color: var(--text-muted);">
                    <span><i class="fas fa-layer-group"></i> ${(p.top_features || "").split('+')[0]}...</span>
                    <span style="color: ${p.fraud_rate > 50 ? 'var(--severity-high)' : 'var(--text-main)'};"><i class="fas fa-chart-line"></i> ${p.fraud_rate}% Fraud Rate</span>
                    <span><i class="fas fa-history"></i> Seen: ${p.seen_count}</span>
                    <span><i class="fas fa-gavel"></i> ${p.previous_action || "None"}</span>
                </div>
            `;
            list.appendChild(div);
        });
    };

    window.boSimulateAction = async function(action) {
        if (!window.boSelectedPatternId) return;
        
        try {
            await fetch('/api/actions/simulate', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ pattern_id: window.boSelectedPatternId, action_type: action })
            });
            
            const timestamp = new Date().toLocaleString();
            window.boActionLog.unshift({ action, timestamp, pattern_id: window.boSelectedPatternId });
            window.boRenderActionLog();
            
            await window.boInitPatterns();
            window.boUpdateMetrics();

        } catch (e) {
            console.error(e);
        }
    };

    window.boRenderActionLog = function() {
        const logDiv = document.getElementById('action-log');
        if (!logDiv) return;
        if (window.boActionLog.length === 0) {
            logDiv.innerHTML = '<p style="font-style: italic;">No actions executed yet.</p>';
            return;
        }
        
        logDiv.innerHTML = window.boActionLog.slice(0, 5).map(log => `
            <div style="padding: 0.5rem; border-bottom: 1px solid var(--border-color);">
                <strong>${log.action}</strong> - ${log.timestamp}<br>
                <span style="font-size: 0.75rem;">Pattern: ${log.pattern_id}</span>
            </div>
        `).join('');
    };

    window.boUpdateMetrics = function() {
        const pElem = document.getElementById('m-active-patterns');
        if (pElem) pElem.innerText = window.boCurrentPatterns.length;
        
        const sarsFiled = window.boActionLog.filter(a => a.action === 'File SAR').length;
        const accountsFrozen = window.boActionLog.filter(a => a.action === 'Freeze Accounts').length;
        
        const aElem = document.getElementById('m-actions-today');
        if (aElem) aElem.innerText = window.boActionLog.length;
        
        const sElem = document.getElementById('m-sars-filed');
        if (sElem) sElem.innerText = sarsFiled;
        
        const fElem = document.getElementById('m-accounts-frozen');
        if (fElem) fElem.innerText = accountsFrozen;
    };

    window.boInitPatterns();
}

function renderBankOpsHoldsView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading account holds...</p></div>`;
    
    // Fetch transactions that are held or confirmed fraud
    fetch('/api/transactions')
        .then(r => r.json())
        .then(data => {
            const heldTransactions = data.filter(txn => 
                txn.review_status === 'Confirmed Fraud' || 
                txn.risk_score > 85
            ).slice(0, 20);
            
            if (heldTransactions.length === 0) {
                container.innerHTML = `
                    <h1 class="font-display" style="margin-bottom: 2rem;">Account holds</h1>
                    <div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">
                        <i class="fas fa-lock" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                        <p>No accounts currently on hold.</p>
                    </div>
                `;
                return;
            }
            
            const rowsHtml = heldTransactions.map(txn => {
                const reason = txn.primary_flag || 'High risk pattern detected';
                const status = txn.review_status === 'Confirmed Fraud' ? 'Confirmed Fraud' : 'Under Review';
                
                return `
                    <tr>
                        <td class="font-data">${txn.transaction_id}</td>
                        <td>${StatusBadge(status)}</td>
                        <td class="font-data">${reason}</td>
                        <td style="text-align: right;">
                            <button class="btn btn-outline" style="padding: 6px 12px; font-size: 12px;" onclick="releaseHold('${txn.transaction_id}')">Release</button>
                        </td>
                    </tr>
                `;
            }).join('');
            
            container.innerHTML = `
                <h1 class="font-display" style="margin-bottom: 2rem;">Account holds</h1>
                <div class="surface" style="padding: 0; margin-bottom: 1.5rem;">
                    <table class="data-table">
                        <thead><tr><th>Transaction</th><th>Status</th><th>Reason</th><th></th></tr></thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading holds: ${e.message}</div>`;
        });
}

function renderBankOpsReversalsView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading reversals ledger...</p></div>`;
    
    // Fetch confirmed fraud transactions for reversals ledger
    fetch('/api/transactions')
        .then(r => r.json())
        .then(data => {
            const reversedTransactions = data.filter(txn => 
                txn.review_status === 'Confirmed Fraud'
            ).slice(0, 20);
            
            if (reversedTransactions.length === 0) {
                container.innerHTML = `
                    <h1 class="font-display" style="margin-bottom: 2rem;">Reversals Ledger</h1>
                    <div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">
                        <i class="fas fa-undo" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                        <p>No reversals recorded.</p>
                    </div>
                `;
                return;
            }
            
            const rowsHtml = reversedTransactions.map(txn => {
                const date = txn.transaction_time ? new Date(txn.transaction_time).toLocaleDateString() : 'Unknown';
                const disputeId = `DSP-${txn.transaction_id.slice(-4)}`;
                
                return `
                    <tr>
                        <td>${date}</td>
                        <td class="font-data">${disputeId}</td>
                        <td>${txn.customer_name || 'Unknown'}</td>
                        <td class="font-data">$${txn.amount ? txn.amount.toFixed(2) : '0.00'}</td>
                    </tr>
                `;
            }).join('');
            
            container.innerHTML = `
                <h1 class="font-display" style="margin-bottom: 2rem;">Reversals Ledger</h1>
                <div class="surface" style="padding: 0;">
                    <table class="data-table">
                        <thead><tr><th>Date</th><th>Dispute ID</th><th>Customer</th><th>Amount Reversed</th></tr></thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading reversals: ${e.message}</div>`;
        });
}

function renderBankOpsExportsView(container) {
    container.innerHTML = `
        <h1 class="font-display" style="margin-bottom: 2rem;">Compliance Exports</h1>
        <div class="surface" style="padding: 1.5rem;">
            <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">SAR Narrative Generation</div>
            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 1rem;">Generate SAR-style narratives from confirmed fraud cases for compliance filing.</p>
            
            <div style="margin-bottom: 1rem;">
                <input type="text" id="sar-txn-id" placeholder="Transaction ID (e.g., TXN0054871)" style="max-width: 300px;">
            </div>
            <button class="btn btn-primary" onclick="generateSARNarrative()">Generate Draft</button>
            
            <div id="sar-output" style="margin-top: 1.5rem; display: none;">
                <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem;">Generated Narrative</div>
                <textarea id="sar-text" rows="8" style="width: 100%; font-family: monospace; font-size: 12px;"></textarea>
                <div style="margin-top: 1rem; display: flex; gap: 1rem;">
                    <button class="btn btn-outline" onclick="copySARNarrative()">Copy to Clipboard</button>
                    <button class="btn btn-primary" onclick="downloadSAR()">Download PDF</button>
                </div>
            </div>
        </div>
    `;
    
    window.generateSARNarrative = async function() {
        const txnId = document.getElementById('sar-txn-id').value.trim();
        const outputDiv = document.getElementById('sar-output');
        const sarText = document.getElementById('sar-text');
        
        if (!txnId) {
            alert('Please enter a transaction ID');
            return;
        }
        
        try {
            const res = await fetch(`/api/transactions/${txnId}`);
            const data = await res.json();
            
            // Generate SAR-style narrative
            const narrative = `
SUSPICIOUS ACTIVITY REPORT (SAR) - DRAFT
=========================================
Transaction ID: ${data.transaction_id}
Date of Report: ${new Date().toLocaleDateString()}
Reporting Institution: FraudReasoner Bank

NARRATIVE
----------
Subject: ${data.customer_name}
Account Number: ${data.from_account_number || 'N/A'}
Transaction Amount: $${data.amount ? data.amount.toFixed(2) : '0.00'}
Transaction Date: ${data.transaction_time || 'N/A'}
Risk Score: ${data.risk_score}/100
Primary Flag: ${data.primary_flag || 'Unknown Pattern'}

KEY RISK FACTORS
---------------
${Object.keys(data.feature_importances || {}).slice(0, 5).map(k => 
    `- ${k.replace(/_/g, ' ')}: ${Math.round(Math.abs(data.feature_importances[k]) * 100)}% impact`
).join('\n')}

DECISION
--------
Transaction marked as ${data.review_status || 'Under Review'}.
Recommendation: File SAR due to elevated risk indicators.

This narrative is auto-generated for compliance review purposes.
            `.trim();
            
            sarText.value = narrative;
            outputDiv.style.display = 'block';
        } catch (e) {
            alert('Error fetching transaction: ' + e.message);
        }
    };
    
    window.copySARNarrative = function() {
        const sarText = document.getElementById('sar-text');
        sarText.select();
        document.execCommand('copy');
        alert('Narrative copied to clipboard');
    };
    
    window.downloadSAR = function() {
        const text = document.getElementById('sar-output').innerText;
        const txnId = document.getElementById('sar-txn-id').value || 'Unknown';
        const printWindow = window.open('', '_blank', 'height=800,width=800');
        printWindow.document.write('<html><head><title>SAR Narrative - ' + txnId + '</title>');
        printWindow.document.write('<style>body { font-family: sans-serif; padding: 40px; color: #333; line-height: 1.6; } h2 { color: #0A2540; border-bottom: 2px solid #0A2540; padding-bottom: 10px; } .content { white-space: pre-wrap; font-family: monospace; background: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px; margin-top: 20px; }</style>');
        printWindow.document.write('</head><body>');
        printWindow.document.write('<h2>Suspicious Activity Report (SAR) Draft</h2>');
        printWindow.document.write('<p><strong>Transaction Reference:</strong> ' + txnId + '</p>');
        printWindow.document.write('<p><strong>Generated on:</strong> ' + new Date().toLocaleString() + '</p>');
        printWindow.document.write('<div class="content">' + text.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>');
        printWindow.document.write('</body></html>');
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); }, 250);
    };
}

function renderBankOpsHealthView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading model health...</p></div>`;
    
    // Calculate model health metrics from Supabase data
    fetch('/api/dashboard/stats')
        .then(r => r.json())
        .then(data => {
            const total = data.total || 0;
            const highRisk = data.high_risk || 0;
            const falsePositiveRate = total > 0 ? ((data.closed_cases || 0) / total * 100).toFixed(1) : 0;
            
            container.innerHTML = `
                <h1 class="font-display" style="margin-bottom: 2rem;">Model Health</h1>
                <div class="dashboard-grid" style="grid-template-columns: repeat(3, 1fr); margin-bottom: 2rem;">
                    <div class="surface" style="padding: 1.5rem;">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem;">Total Transactions</div>
                        <div class="font-display text-xl">${total.toLocaleString()}</div>
                    </div>
                    <div class="surface" style="padding: 1.5rem;">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem;">High Risk Rate</div>
                        <div class="font-display text-xl" style="color: var(--severity-high);">${total > 0 ? (highRisk / total * 100).toFixed(1) : 0}%</div>
                    </div>
                    <div class="surface" style="padding: 1.5rem;">
                        <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem;">Resolution Rate</div>
                        <div class="font-display text-xl" style="color: var(--severity-low);">${falsePositiveRate}%</div>
                    </div>
                </div>
                <div class="surface" style="padding: 1.5rem;">
                    <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">Model Performance Summary</div>
                    <p style="font-size: var(--text-sm); color: var(--text-muted);">
                        Based on ${total.toLocaleString()} transactions analyzed, the model has identified ${highRisk.toLocaleString()} high-risk cases. 
                        The current resolution rate is ${falsePositiveRate}%. Review the pattern intelligence hub for detailed risk distribution analysis.
                    </p>
                </div>
            `;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading model health: ${e.message}</div>`;
        });
}

function renderBankOpsRulesView(container) {
    container.innerHTML = `
        <h1 class="font-display" style="margin-bottom: 2rem;">System Rules</h1>
        <div class="surface" style="padding: 1.5rem;">
            <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 1rem;">Risk Threshold Configuration</div>
            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 1.5rem;">
                Adjust the risk score thresholds for transaction classification. Changes will affect how transactions are categorized as Low, Medium, or High risk.
            </p>
            
            <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                <div>
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">High Risk Threshold (≥)</label>
                    <div style="display: flex; gap: 1rem; align-items: center;">
                        <input type="number" value="85" min="0" max="100" step="5" style="max-width: 100px;">
                        <span style="font-size: var(--text-sm); color: var(--text-muted);">Current: 85</span>
                    </div>
                </div>
                
                <div>
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Medium Risk Threshold (≥)</label>
                    <div style="display: flex; gap: 1rem; align-items: center;">
                        <input type="number" value="50" min="0" max="100" step="5" style="max-width: 100px;">
                        <span style="font-size: var(--text-sm); color: var(--text-muted);">Current: 50</span>
                    </div>
                </div>
                
                <div style="margin-top: 1rem;">
                    <button class="btn btn-primary" onclick="previewRuleChange()">Preview Impact</button>
                    <button class="btn btn-outline" onclick="saveRuleChanges()">Save Changes</button>
                </div>
            </div>
            
            <div id="rule-impact" style="margin-top: 1.5rem; display: none; padding: 1rem; background: var(--bg-secondary); border-radius: var(--radius-sm);">
                <div class="text-xs text-muted font-semibold" style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.5rem;">Impact Preview</div>
                <p style="font-size: var(--text-sm); color: var(--text-muted);">
                    Changing thresholds would reclassify approximately <strong>14 cases</strong> from medium to high risk.
                </p>
            </div>
        </div>
    `;
    
    window.previewRuleChange = function() {
        const impactDiv = document.getElementById('rule-impact');
        impactDiv.style.display = 'block';
    };
    
    window.saveRuleChanges = function() {
        alert('Rule changes would be saved to the system configuration database.');
    };
}

window.releaseHold = async function(txnId) {
    if (!confirm(`Release hold on transaction ${txnId}?`)) return;
    
    try {
        await fetch('/api/transactions/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                transaction_id: txnId, 
                action: 'APPROVED', 
                actor_role: 'bank_ops',
                notes: 'Hold released by Bank Ops'
            })
        });
        
        alert('Hold released successfully');
        // Reload the view
        renderBankOpsHoldsView(document.getElementById('main-content'));
    } catch (e) {
        alert('Error releasing hold: ' + e.message);
    }
};

// Chatbot functions
window.sendChatMessage = async function() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    const messagesContainer = document.getElementById('chat-messages');
    
    if (!message) return;
    
    const c = window.currentInvestigatingCase;
    if (!c) {
        alert('No transaction selected. Please select a case from the queue first.');
        return;
    }
    
    // Add user message
    const userMsg = document.createElement('div');
    userMsg.style.cssText = 'background: var(--accent); color: white; padding: 0.75rem; border-radius: var(--radius-md); align-self: flex-end; max-width: 90%;';
    userMsg.textContent = message;
    messagesContainer.appendChild(userMsg);
    
    // Clear input
    input.value = '';
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    
    // Add loading indicator
    const loadingMsg = document.createElement('div');
    loadingMsg.style.cssText = 'background: var(--bg-secondary); padding: 0.75rem; border-radius: var(--radius-md); align-self: flex-start; max-width: 90%;';
    loadingMsg.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Thinking...';
    loadingMsg.id = 'chat-loading';
    messagesContainer.appendChild(loadingMsg);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    
    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                transaction_id: c.id,
                message: message,
                history: []
            })
        });
        
        const data = await res.json();
        
        // Remove loading indicator
        const loading = document.getElementById('chat-loading');
        if (loading) loading.remove();
        
        // Add bot response
        const botMsg = document.createElement('div');
        botMsg.style.cssText = 'background: var(--bg-secondary); padding: 0.75rem; border-radius: var(--radius-md); align-self: flex-start; max-width: 90%;';
        botMsg.innerHTML = data.response || data.message || 'Error processing request';
        messagesContainer.appendChild(botMsg);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
        
    } catch (e) {
        // Remove loading indicator
        const loading = document.getElementById('chat-loading');
        if (loading) loading.remove();
        
        const errorMsg = document.createElement('div');
        errorMsg.style.cssText = 'background: #FEE2E2; color: #EF4444; padding: 0.75rem; border-radius: var(--radius-md); align-self: flex-start; max-width: 90%;';
        errorMsg.textContent = 'Error: Could not connect to chatbot. Please try again.';
        messagesContainer.appendChild(errorMsg);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
};

window.sendQuickQuestion = function(question) {
    const input = document.getElementById('chat-input');
    input.value = question;
    sendChatMessage();
};


// ==========================================
// PATTERN INTELLIGENCE HUB (FRAUD MANAGER)
// ==========================================
function renderPatternHubView(container) {
    container.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 2rem;">
            <div>
                <h1 class="font-display">Pattern Intelligence Hub</h1>
                <p class="text-muted" style="margin-top: 0.5rem;">Cross-departmental visibility and task assignment.</p>
            </div>
            <div>
                <button class="btn btn-outline" onclick="switchPatternTab('strategy')" id="tab-strategy" style="background: var(--bg-secondary);">Fraud Strategy</button>
                <button class="btn btn-outline" onclick="switchPatternTab('policy')" id="tab-policy">Policy & Strategy</button>
            </div>
        </div>
        
        <div id="pattern-alert-strip" style="background: rgba(239, 68, 68, 0.1); border-left: 4px solid var(--severity-high); padding: 1rem 1.5rem; border-radius: 4px; margin-bottom: 2rem;">
            <div style="display: flex; gap: 1rem; align-items: center;">
                <i class="fas fa-exclamation-triangle" style="color: var(--severity-high);"></i>
                <div>
                    <h4 style="color: var(--severity-high); margin-bottom: 0.25rem;">Suspicious Transaction Patterns surge</h4>
                    <p style="font-size: var(--text-sm); color: var(--text-secondary);">12 cases from ACC0927914560 in the last 90 minutes. Consider account hold.</p>
                </div>
                <div style="flex-grow: 1;"></div>
            </div>
        </div>

        <div id="pattern-content">
            <!-- Content rendered via switchPatternTab -->
        </div>
    `;
    
    // Default tab
    switchPatternTab('strategy');
}

window.switchPatternTab = function(tab) {
    ['strategy', 'policy'].forEach(t => {
        const btn = document.getElementById('tab-' + t);
        if(btn) btn.style.background = (t === tab) ? 'var(--bg-secondary)' : 'transparent';
    });
    
    const content = document.getElementById('pattern-content');
    if(tab === 'strategy') {
        content.innerHTML = `
            <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 2rem;">
                <div>
                    <h3 class="font-display" style="margin-bottom: 1rem;">Active Fraud Patterns</h3>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                        <div class="surface" style="padding: 1.5rem; border: 1px solid var(--accent); cursor: pointer; transition: all 0.2s;" onclick="viewPatternCluster('Ring Pattern', 45)">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 1rem;">
                                <strong>Ring Pattern</strong>
                                <span class="badge high">82% Fraud Rate</span>
                            </div>
                            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 1rem;">Coordinated transfers across multiple new devices.</p>
                            <div style="font-size: var(--text-xs); color: var(--accent); font-weight: 600;">View 45 cases →</div>
                        </div>
                        <div class="surface" style="padding: 1.5rem; cursor: pointer; transition: all 0.2s;" onclick="viewPatternCluster('Velocity Spike', 112)">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 1rem;">
                                <strong>Velocity Spike</strong>
                                <span class="badge medium">45% Fraud Rate</span>
                            </div>
                            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 1rem;">High frequency of transactions in a 24h window.</p>
                            <div style="font-size: var(--text-xs); color: var(--accent); font-weight: 600;">View 112 cases →</div>
                        </div>
                        <div class="surface" style="padding: 1.5rem; cursor: pointer; transition: all 0.2s;" onclick="viewPatternCluster('Synthetic Identity', 8)">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 1rem;">
                                <strong>Synthetic Identity</strong>
                                <span class="badge high">91% Fraud Rate</span>
                            </div>
                            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 1rem;">Mismatch in demographic data and established credit history.</p>
                            <div style="font-size: var(--text-xs); color: var(--accent); font-weight: 600;">View 8 cases →</div>
                        </div>
                        <div class="surface" style="padding: 1.5rem; cursor: pointer; transition: all 0.2s;" onclick="viewPatternCluster('Foreign Request', 340)">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 1rem;">
                                <strong>Foreign Request</strong>
                                <span class="badge low">12% Fraud Rate</span>
                            </div>
                            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 1rem;">IP location mismatch with registered address.</p>
                            <div style="font-size: var(--text-xs); color: var(--accent); font-weight: 600;">View 340 cases →</div>
                        </div>
                    </div>
                </div>
                <div>
                    <h3 class="font-display" style="margin-bottom: 1rem;">Pattern Distribution</h3>
                    <div class="surface" style="padding: 1.5rem;">
                        <canvas id="patternDistributionChart" style="max-height: 250px;"></canvas>
                    </div>
                </div>
            </div>
            
            <div class="surface" style="padding: 1.5rem; margin-top: 2rem;">
                <h3 class="font-display" style="margin-bottom: 1rem;">Fraud Rate by Pattern</h3>
                <canvas id="fraudRateChart" style="max-height: 250px;"></canvas>
            </div>
        `;
        
        // Initialize charts after content is rendered
        setTimeout(initializePatternCharts, 100);
    } else if (tab === 'policy') {
        content.innerHTML = `
            <div class="surface" style="padding: 2rem;">
                <h3 class="font-display" style="margin-bottom: 1rem;">Pattern Library & Base Rates</h3>
                <table class="data-table">
                    <thead><tr><th>Pattern Type</th><th>Historical Fraud Rate</th><th>Total Seen</th><th>Last Action</th></tr></thead>
                    <tbody>
                        <tr><td>Suspicious Transaction Patterns</td><td class="font-data">34.2%</td><td class="font-data">1,402</td><td>Rules updated 2d ago</td></tr>
                        <tr><td>Velocity Spike</td><td class="font-data">45.8%</td><td class="font-data">8,921</td><td>Threshold adjusted</td></tr>
                        <tr><td>High Risk Score</td><td class="font-data">67.1%</td><td class="font-data">4,110</td><td>Auto-escalate enabled</td></tr>
                        <tr><td>Foreign Request</td><td class="font-data">12.4%</td><td class="font-data">12,044</td><td>SMS verification enabled</td></tr>
                    </tbody>
                </table>
            </div>
        `;
    }
};

window.initializePatternCharts = async function() {
    try {
        const res = await fetch('/api/patterns');
        const patterns = await res.json();
        
        if (patterns && patterns.length > 0) {
            // Pattern Distribution Chart (Doughnut)
            const patternCtx = document.getElementById('patternDistributionChart');
            if (patternCtx) {
                const patternLabels = patterns.map(p => p.pattern_name);
                const patternData = patterns.map(p => p.seen_count);
                
                new Chart(patternCtx.getContext('2d'), {
                    type: 'doughnut',
                    data: {
                        labels: patternLabels,
                        datasets: [{
                            data: patternData,
                            backgroundColor: [
                                '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6'
                            ],
                            borderWidth: 2,
                            borderColor: '#ffffff'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: {
                                position: 'bottom',
                                labels: {
                                    font: { size: 11 },
                                    padding: 10
                                }
                            }
                        }
                    }
                });
            }
            
            // Fraud Rate Chart (Bar)
            const fraudCtx = document.getElementById('fraudRateChart');
            if (fraudCtx) {
                const patternLabels = patterns.map(p => p.pattern_name);
                const fraudData = patterns.map(p => p.fraud_rate);
                
                new Chart(fraudCtx.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: patternLabels,
                        datasets: [{
                            label: 'Fraud Rate (%)',
                            data: fraudData,
                            backgroundColor: fraudData.map(rate => 
                                rate >= 50 ? '#EF4444' : rate >= 30 ? '#F59E0B' : '#10B981'
                            ),
                            borderRadius: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: false }
                        },
                        scales: {
                            y: {
                                beginAtZero: true,
                                max: 100,
                                ticks: {
                                    callback: value => value + '%'
                                }
                            }
                        }
                    }
                });
            }
        }
    } catch (error) {
        console.error('Error loading pattern charts:', error);
    }
};

window.viewPatternCluster = async function(patternName, caseCount) {
    const content = document.getElementById('pattern-content');
    content.innerHTML = `
        <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 2rem;">
            <button class="btn btn-outline" onclick="switchPatternTab('strategy')"><i class="fas fa-arrow-left"></i> Back</button>
            <h2 class="font-display">${patternName} - Cluster Details</h2>
            <span class="badge high">${caseCount} cases</span>
        </div>
        <div class="surface" style="padding: 2rem;">
            <div style="text-align: center; padding: 2rem;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: var(--accent);"></i>
                <p style="margin-top: 1rem; color: var(--text-muted);">Loading transactions for ${patternName}...</p>
            </div>
        </div>
    `;

    try {
        const res = await fetch(`/api/patterns/${encodeURIComponent(patternName)}/transactions`);
        const data = await res.json();
        
        // Ensure transactions is always an array
        const transactions = Array.isArray(data) ? data : (data.transactions || []);
        
        if (!transactions || transactions.length === 0) {
            content.innerHTML = `
                <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 2rem;">
                    <button class="btn btn-outline" onclick="switchPatternTab('strategy')"><i class="fas fa-arrow-left"></i> Back</button>
                    <h2 class="font-display">${patternName} - Cluster Details</h2>
                    <span class="badge high">${caseCount} cases</span>
                </div>
                <div class="surface" style="padding: 2rem; text-align: center;">
                    <i class="fas fa-inbox" style="font-size: 2rem; color: var(--text-muted);"></i>
                    <p style="margin-top: 1rem; color: var(--text-muted);">No transactions found for this pattern.</p>
                </div>
            `;
            return;
        }

        content.innerHTML = `
            <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 2rem;">
                <button class="btn btn-outline" onclick="switchPatternTab('strategy')"><i class="fas fa-arrow-left"></i> Back</button>
                <h2 class="font-display">${patternName} - Cluster Details</h2>
                <span class="badge high">${transactions.length} cases</span>
            </div>
            <div class="surface" style="padding: 0;">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Transaction ID</th>
                            <th>Account</th>
                            <th>Amount</th>
                            <th>Risk Score</th>
                            <th>Key Risk Drivers</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${transactions.map(txn => `
                            <tr>
                                <td class="font-data">${txn.transaction_id || txn.id || 'N/A'}</td>
                                <td>${txn.account_id || txn.customer_name || 'N/A'}</td>
                                <td class="font-data">$${txn.transaction_amount || txn.amount || '0'}</td>
                                <td>
                                    <span class="badge ${txn.risk_score >= 80 ? 'high' : txn.risk_score >= 50 ? 'medium' : 'low'}">
                                        ${txn.risk_score || 0}%
                                    </span>
                                </td>
                                <td>
                                    <div style="font-size: var(--text-xs); color: var(--text-muted);">
                                        ${txn.key_risk_drivers && txn.key_risk_drivers.length > 0 
                                            ? txn.key_risk_drivers.slice(0, 3).map(d => 
                                                `<div style="margin-bottom: 2px;">
                                                    <strong>${d.feature}:</strong> ${d.percentage}% - ${d.impact}
                                                </div>`
                                            ).join('')
                                            : 'No drivers available'
                                        }
                                    </div>
                                </td>
                                <td>
                                    <button class="btn btn-outline" style="padding: 4px 12px; font-size: 12px;" onclick="viewTransactionDetails('${txn.transaction_id || txn.id}')">
                                        View Details
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    } catch (error) {
        console.error('Error loading pattern transactions:', error);
        content.innerHTML = `
            <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 2rem;">
                <button class="btn btn-outline" onclick="switchPatternTab('strategy')"><i class="fas fa-arrow-left"></i> Back</button>
                <h2 class="font-display">${patternName} - Cluster Details</h2>
            </div>
            <div class="surface" style="padding: 2rem; text-align: center;">
                <i class="fas fa-exclamation-triangle" style="font-size: 2rem; color: var(--severity-high);"></i>
                <p style="margin-top: 1rem; color: var(--text-muted);">Error loading transactions: ${error.message}</p>
            </div>
        `;
    }
};

window.viewTransactionDetails = async function(transactionId) {
    try {
        const res = await fetch(`/api/explain/${transactionId}`);
        const data = await res.json();
        
        const modal = document.createElement('div');
        modal.style.cssText = `
            position: fixed; inset: 0; background: rgba(17, 24, 39, 0.6); z-index: 1000;
            display: flex; align-items: center; justify-content: center; backdrop-filter: blur(4px);
        `;
        
        modal.innerHTML = `
            <div class="surface" style="width: 600px; max-height: 80vh; overflow-y: auto; padding: 2rem; position: relative;">
                <button onclick="this.closest('div[style*=\"position: fixed\"]').remove()" 
                    style="position: absolute; right: 1rem; top: 1rem; background: transparent; border: none; 
                    color: var(--text-muted); cursor: pointer; font-size: 1.2rem;">
                    <i class="fas fa-times"></i>
                </button>
                
                <h3 class="font-display" style="margin-bottom: 1.5rem;">Transaction Details - ${transactionId}</h3>
                
                <div style="margin-bottom: 1.5rem;">
                    <h4 style="font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); margin-bottom: 0.5rem;">
                        Why this transaction is in the cluster:
                    </h4>
                    <div style="background: var(--bg-secondary); padding: 1rem; border-radius: var(--radius-md);">
                        ${data.key_risk_drivers && data.key_risk_drivers.length > 0 
                            ? data.key_risk_drivers.map(d => `
                                <div style="margin-bottom: 0.75rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-primary);">
                                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                                        <strong style="color: var(--text-primary);">${d.feature}</strong>
                                        <span class="badge ${d.percentage >= 50 ? 'high' : d.percentage >= 25 ? 'medium' : 'low'}">
                                            ${d.percentage}%
                                        </span>
                                    </div>
                                    <p style="font-size: var(--text-sm); color: var(--text-muted); margin: 0;">
                                        ${d.impact}
                                    </p>
                                </div>
                            `).join('')
                            : '<p style="color: var(--text-muted);">No SHAP drivers available for this transaction.</p>'
                        }
                    </div>
                </div>
                
                <div style="margin-bottom: 1.5rem;">
                    <h4 style="font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); margin-bottom: 0.5rem;">
                        Risk Score: ${data.risk_score || 'N/A'}%
                    </h4>
                    <p style="font-size: var(--text-sm); color: var(--text-muted);">
                        ${data.explanation || 'No explanation available.'}
                    </p>
                </div>
                
                <div style="display: flex; gap: 1rem; margin-top: 2rem;">
                    <button class="btn btn-primary" onclick="this.closest('div[style*=\"position: fixed\"]').remove()">Close</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
    } catch (error) {
        console.error('Error loading transaction details:', error);
        alert('Error loading transaction details: ' + error.message);
    }
};


// ==========================================
// UX INTEGRATION HELPERS
// ==========================================
function timeAgo(dateString) {
    if (!dateString || dateString === 'Unknown') return 'some time ago';
    const now = new Date();
    
    let date;
    const matchDMY = String(dateString).trim().match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(\d{2}):(\d{2}))?/);
    if (matchDMY) {
        const day = parseInt(matchDMY[1], 10);
        const month = parseInt(matchDMY[2], 10) - 1;
        const year = parseInt(matchDMY[3], 10);
        const hour = matchDMY[4] ? parseInt(matchDMY[4], 10) : 0;
        const min = matchDMY[5] ? parseInt(matchDMY[5], 10) : 0;
        date = new Date(year, month, day, hour, min);
    } else {
        date = new Date(dateString);
    }
    
    const seconds = Math.floor((now - date) / 1000);
    if (isNaN(seconds) || seconds < 0) return 'just now';
    if (seconds < 60) return 'just now';
    
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    const days = Math.floor(hours / 24);
    return `${days} day${days > 1 ? 's' : ''} ago`;
}

function updateSidebarQueueCounters() {
    if (!currentUserProfile || currentUserProfile.role !== 'fraud_manager') return;
    
    fetch('/api/transactions')
    .then(r => r.json())
    .then(data => {
        let attention = 0;
        let junior = 0;
        let review = 0;
        let escalated = 0;
        let closed = 0;
        
        data.forEach(t => {
            const status = t.review_status || t.state;
            if (status === 'PENDING_TRIAGE') {
                attention++;
            } else if (status === 'ASSIGNED_TO_JUNIOR') {
                junior++;
            } else if (status === 'UNDER_REVIEW' || status === 'Under Review') {
                review++;
            } else if (status === 'ESCALATED_TO_SENIOR' || status === 'Escalated') {
                escalated++;
            } else if (['APPROVED', 'CONFIRMED_FRAUD', 'COMPLETED', 'Approved', 'Confirmed Fraud'].includes(status)) {
                closed++;
            }
        });
        
        const elAtt = document.getElementById('counter-attention');
        const elJun = document.getElementById('counter-junior');
        const elRev = document.getElementById('counter-review');
        const elEsc = document.getElementById('counter-escalated');
        const elClo = document.getElementById('counter-closed');
        
        if (elAtt) elAtt.innerText = attention;
        if (elJun) elJun.innerText = junior;
        if (elRev) elRev.innerText = review;
        if (elEsc) elEsc.innerText = escalated;
        if (elClo) elClo.innerText = closed;
    }).catch(err => console.error("Error updating queue counters:", err));
}

function openExplainModal(txnId) {
    let modal = document.getElementById('explain-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'explain-modal';
        modal.className = 'modal-overlay';
        modal.style.cssText = `
            position: fixed;
            top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0,0,0,0.5);
            backdrop-filter: blur(4px);
            display: flex; align-items: center; justify-content: center;
            z-index: 10000;
        `;
        document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    
    modal.innerHTML = `
        <div class="surface" style="width: 90%; max-width: 700px; max-height: 85vh; overflow-y: auto; padding: 2rem; border-radius: var(--radius-lg); position: relative; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);">
            <button onclick="closeExplainModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted);"><i class="fas fa-times"></i></button>
            <h2 class="font-display" style="margin-bottom: 1.5rem; display: flex; align-items: center; gap: 10px;">
                <i class="fas fa-robot" style="color: var(--accent);"></i> Explanation for ${txnId}
            </h2>
            <div style="text-align: center; padding: 3rem 0; color: var(--text-secondary);">
                <i class="fas fa-spinner fa-spin fa-2x" style="margin-bottom: 1rem; color: var(--accent);"></i>
                <p>Generating case breakdown and loading SHAP values...</p>
            </div>
        </div>
    `;

    fetch(`/api/explain/${txnId}`, { method: 'POST' })
    .then(r => {
        if (!r.ok) throw new Error("Explanation failed: " + r.statusText);
        return r.json();
    })
    .then(data => {
        fetch(`/api/transactions/${txnId}`)
        .then(res => res.json())
        .then(t => {
            const score = Number(t.risk_score || 0);
            let riskLevel = 'LOW';
            let riskClass = 'low';
            if (score >= 70) { riskLevel = 'HIGH'; riskClass = 'high'; }
            else if (score >= 40) { riskLevel = 'MEDIUM'; riskClass = 'medium'; }

            let driversHtml = '';
            if (data.key_risk_drivers && data.key_risk_drivers.length > 0) {
                data.key_risk_drivers.forEach(d => {
                    driversHtml += `
                        <div style="margin-bottom: 0.75rem; border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;">
                            <div style="display: flex; justify-content: space-between; font-weight: 600; font-size: var(--text-sm);">
                                <span>${d.factor}</span>
                                <span class="font-data" style="color: var(--severity-high);">${d.weight}</span>
                            </div>
                            <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${d.explanation}</div>
                        </div>
                    `;
                });
            } else {
                driversHtml = '<p style="color: var(--text-muted); font-size: var(--text-sm);">No SHAP drivers available.</p>';
            }

            let checklistHtml = '';
            if (data.analyst_checklist && data.analyst_checklist.length > 0) {
                data.analyst_checklist.forEach(item => {
                    checklistHtml += `<li style="margin-bottom: 6px; font-size: var(--text-sm); display: flex; gap: 8px; align-items: flex-start;"><i class="fas fa-check-square" style="color: var(--accent); margin-top: 3px;"></i> <span>${item}</span></li>`;
                });
            } else {
                checklistHtml = '<p style="color: var(--text-muted); font-size: var(--text-sm);">No checklist items available.</p>';
            }

            modal.innerHTML = `
                <div class="surface" style="width: 95%; max-width: 750px; max-height: 90vh; overflow-y: auto; padding: 2rem; border-radius: var(--radius-lg); position: relative; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); background: white; border: 1px solid var(--border-primary);">
                    <button onclick="closeExplainModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted);"><i class="fas fa-times"></i></button>
                    
                    <h2 class="font-display" style="margin-bottom: 1.5rem; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem; color: var(--text-primary);">
                        <i class="fas fa-brain" style="color: var(--accent);"></i> Explanation Hub — ${txnId}
                    </h2>
                    
                    <div style="display: flex; gap: 1rem; align-items: center; margin-bottom: 1.5rem; background: var(--bg-secondary); padding: 1rem; border-radius: 8px;">
                        <div>
                            <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted); font-weight: 600;">Risk Classification</div>
                            <span class="badge ${riskClass}" style="font-size: var(--text-base); font-weight: 700; padding: 4px 12px; border-radius: 6px; display: inline-block; margin-top: 4px;">${riskLevel} (${score})</span>
                        </div>
                        <div style="border-left: 1px solid var(--border-primary); padding-left: 1rem;">
                            <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted); font-weight: 600;">Primary Anomaly</div>
                            <div style="font-weight: 600; font-size: var(--text-sm); margin-top: 4px; color: var(--text-primary);">${t.primary_flag || 'Suspicious Transaction Patterns'}</div>
                        </div>
                    </div>

                    <div style="margin-top: 1.5rem;">
                        <h3 style="font-size: var(--text-sm); text-transform: uppercase; color: var(--text-muted); font-weight: 600; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;"><i class="fas fa-robot" style="color: var(--accent);"></i> Natural Language Explanation</h3>
                        <div style="background: var(--bg-secondary); padding: 1.5rem; border-radius: var(--radius-lg); font-size: var(--text-base); line-height: 1.6; color: var(--text-primary); border: 1px solid var(--border-primary); max-height: 250px; overflow-y: auto; box-shadow: inset 0 2px 4px rgba(0,0,0,0.02);">
                            ${(data.executive_summary || data.explanation || 'No explanation generated.')}
                        </div>
                    </div>
                    
                    <div style="margin-top: 1.5rem;">
                        <h3 style="font-size: var(--text-sm); text-transform: uppercase; color: var(--text-muted); font-weight: 600; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;"><i class="fas fa-sliders-h" style="color: var(--accent);"></i> XGBoost Key Risk Drivers</h3>
                        <div style="background: var(--bg-primary); padding: 1rem; border: 1px solid var(--border-primary); border-radius: 8px; max-height: 200px; overflow-y: auto;">
                            ${driversHtml}
                        </div>
                    </div>
                </div>
            `;
        });
    })
    .catch(error => {
        modal.innerHTML = `
            <div class="surface" style="width: 90%; max-width: 500px; padding: 2rem; border-radius: var(--radius-lg); position: relative; text-align: center;">
                <button onclick="closeExplainModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted);"><i class="fas fa-times"></i></button>
                <i class="fas fa-exclamation-triangle fa-3x" style="color: var(--severity-high); margin-bottom: 1rem;"></i>
                <h3 class="font-display" style="margin-bottom: 8px;">Failed to load explanation</h3>
                <p style="color: var(--text-secondary); font-size: var(--text-sm); margin-bottom: 1.5rem;">${error.message}</p>
                <button onclick="closeExplainModal()" class="btn" style="padding: 0.5rem 1.5rem; background: var(--accent); color: white; border: none; border-radius: 4px; font-weight: 600; cursor: pointer;">Close</button>
            </div>
        `;
    });
}

function closeExplainModal() {
    const modal = document.getElementById('explain-modal');
    if (modal) modal.style.display = 'none';
}

function openDetailsModal(txnId) {
    let modal = document.getElementById('details-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'details-modal';
        modal.className = 'modal-overlay';
        modal.style.cssText = `
            position: fixed;
            top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0,0,0,0.5);
            backdrop-filter: blur(4px);
            display: flex; align-items: center; justify-content: center;
            z-index: 10000;
        `;
        document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    
    modal.innerHTML = `
        <div class="surface" style="width: 90%; max-width: 700px; max-height: 85vh; overflow-y: auto; padding: 2rem; border-radius: var(--radius-lg); position: relative; background: white;">
            <button onclick="closeDetailsModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted);"><i class="fas fa-times"></i></button>
            <h2 class="font-display" style="margin-bottom: 1.5rem;"><i class="fas fa-info-circle" style="color: var(--accent);"></i> Transaction Details</h2>
            <div style="text-align: center; padding: 2rem;"><i class="fas fa-spinner fa-spin fa-2x"></i></div>
        </div>
    `;

    fetch(`/api/transactions/${txnId}`)
    .then(r => r.json())
    .then(t => {
        const renderBlock = (title, items) => {
            let inner = items.map(([k, v]) => `
                <div style="margin-bottom: 0.75rem;">
                    <div style="font-size: 10px; text-transform: uppercase; color: var(--text-muted); font-weight: 600;">${k}</div>
                    <div style="font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); margin-top: 2px;">${v}</div>
                </div>
            `).join('');
            return `
                <div style="flex: 1; min-width: 200px; background: var(--bg-secondary); padding: 1.25rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <h3 style="font-size: var(--text-sm); font-weight: 700; margin-bottom: 1rem; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;">${title}</h3>
                    ${inner}
                </div>
            `;
        };

        const tx_details = [
            ['Transaction ID', t.transaction_id || t.id],
            ['Source', t.transaction_source || 'DATASET'],
            ['Date / Time', t.created_at || t.timestamp || t.transaction_time || 'Unknown'],
            ['Amount', (t.transaction_source === 'CUSTOMER_PORTAL' ? '₹' : '$') + parseFloat(t.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })]
        ];

        const acc_details = [
            ['Sender Name', t.customer_name || 'Unknown'],
            ['Sender Account', t.from_account_number || '-'],
            ['Beneficiary Name', t.beneficiary_name || 'Unknown'],
            ['Beneficiary Account', t.to_account_number || '-']
        ];

        const risk_details = [
            ['Risk Score', t.risk_score || 'N/A'],
            ['Primary Flag', t.primary_flag || 'None'],
            ['Review Status', t.review_status || t.state || 'PENDING_TRIAGE'],
            ['Assigned Analyst', t.assigned_to || t.reviewed_by || 'Unassigned']
        ];

        let disputeSummaryHtml = '';
        if (t.dispute_id) {
            disputeSummaryHtml = `
                <div style="flex-basis: 100%; background: var(--bg-secondary); padding: 1.25rem; border-radius: 8px; border: 1px solid var(--border-primary); margin-bottom: 0.5rem;">
                    <h3 style="font-size: var(--text-sm); font-weight: 700; margin-bottom: 1rem; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-balance-scale"></i> Dispute Case File Summary</h3>
                    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; font-size: var(--text-sm); margin-bottom: 0.75rem;">
                        <div><strong>Dispute ID:</strong> ${t.dispute_id}</div>
                        <div><strong>Transaction ID:</strong> ${t.transaction_id || t.id}</div>
                        <div><strong>Customer Name:</strong> ${t.customer_name || 'Unknown'}</div>
                        <div><strong>Amount:</strong> ₹${parseFloat(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                        <div><strong>Dispute Reason:</strong> ${t.dispute_reason || 'N/A'}</div>
                        <div><strong>Date Raised:</strong> ${t.created_at || t.timestamp || 'N/A'}</div>
                        <div style="grid-column: span 3;"><strong>Current Status:</strong> ${t.review_status || 'PENDING_TRIAGE'}</div>
                    </div>
                    <div style="font-size: var(--text-sm); border-top: 1px solid var(--border-primary); padding-top: 0.5rem; margin-top: 0.5rem;">
                        <strong>Customer Description:</strong>
                        <blockquote style="margin: 0.25rem 0 0 0; padding: 0.5rem 1rem; border-left: 3px solid var(--border-primary); background: var(--bg-primary); font-style: italic;">
                            "${t.dispute_description || 'No description provided.'}"
                        </blockquote>
                    </div>
                </div>
            `;
        }

        if (currentUserProfile && currentUserProfile.role === 'fraud_manager' && t.dispute_id) {
            const formattedAmount = "₹" + parseFloat(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
            const juniorNotes = t.analyst_notes || t.junior_justification || 'No notes provided by Junior Analyst.';
            const seniorNotes = t.senior_notes || t.senior_justification || 'No notes provided by Senior Analyst.';
            
            let escalationHistoryHtml = 'No escalation history recorded.';
            if (t.approval_chain) {
                escalationHistoryHtml = t.approval_chain.split('->').map(step => step.trim()).filter(Boolean).map(step => `
                    <div style="padding: 4px 8px; background: var(--bg-primary); border-radius: 4px; font-size: var(--text-xs); border: 1px solid var(--border-primary); display: inline-block; margin: 2px;">
                        ${step}
                    </div>
                `).join('') || t.approval_chain;
            }

            modal.innerHTML = `
                <div class="surface" style="width: 95%; max-width: 800px; max-height: 90vh; overflow-y: auto; padding: 2rem; border-radius: var(--radius-lg); position: relative; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); background: white; border: 1px solid var(--border-primary); box-sizing: border-box;">
                    <button onclick="closeDetailsModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted); transition: color 0.2s;" onmouseover="this.style.color='var(--severity-high)'" onmouseout="this.style.color='var(--text-muted)'"><i class="fas fa-times"></i></button>
                    <h2 class="font-display" style="margin-bottom: 1.5rem; border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem; color: var(--text-primary); display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-balance-scale" style="color: var(--accent);"></i> Dispute Case File: ${t.dispute_id}
                    </h2>

                    <div style="display: flex; flex-direction: column; gap: 1.5rem; width: 100%; box-sizing: border-box;">
                        
                        <!-- CUSTOMER INFORMATION -->
                        <div class="surface" style="padding: 1.25rem; border: 1px solid var(--border-primary); border-radius: 8px; box-shadow: none; width: 100%; box-sizing: border-box;">
                            <h3 style="font-size: var(--text-sm); font-weight: 700; margin: 0 0 1rem 0; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;"><i class="fas fa-user"></i> Customer Information</h3>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; font-size: var(--text-sm);">
                                <div><strong>Customer Name:</strong> <span style="white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${t.customer_name || 'Unknown'}</span></div>
                                <div><strong>Transaction ID:</strong> <span style="font-family: monospace; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${t.transaction_id || t.id}</span></div>
                                <div><strong>Amount:</strong> <span style="font-weight: 600; color: var(--accent);">${formattedAmount}</span></div>
                            </div>
                        </div>

                        <!-- DISPUTE INFORMATION -->
                        <div class="surface" style="padding: 1.25rem; border: 1px solid var(--border-primary); border-radius: 8px; box-shadow: none; width: 100%; box-sizing: border-box;">
                            <h3 style="font-size: var(--text-sm); font-weight: 700; margin: 0 0 1rem 0; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;"><i class="fas fa-exclamation-triangle"></i> Dispute Information</h3>
                            <div style="display: flex; flex-direction: column; gap: 0.75rem; font-size: var(--text-sm);">
                                <div><strong>Dispute ID:</strong> <span style="font-family: monospace;">${t.dispute_id}</span></div>
                                <div><strong>Reason:</strong> <span style="white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${t.dispute_reason || 'N/A'}</span></div>
                                <div style="margin-top: 0.25rem;">
                                    <strong>Customer Description:</strong>
                                    <p style="margin: 0.25rem 0 0 0; padding: 0.75rem 1rem; border-left: 3px solid var(--border-secondary); background: var(--bg-secondary); border-radius: 4px; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">
                                        ${t.dispute_description || 'No description provided.'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <!-- INVESTIGATION PROGRESS -->
                        <div class="surface" style="padding: 1.25rem; border: 1px solid var(--border-primary); border-radius: 8px; box-shadow: none; width: 100%; box-sizing: border-box;">
                            <h3 style="font-size: var(--text-sm); font-weight: 700; margin: 0 0 1rem 0; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;"><i class="fas fa-tasks"></i> Investigation Progress</h3>
                            <div style="display: flex; flex-direction: column; gap: 0.75rem; font-size: var(--text-sm);">
                                <div><strong>Assigned To:</strong> <span style="white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${t.assigned_to || t.reviewed_by || 'Unassigned'}</span></div>
                                <div><strong>Current Status:</strong> <span class="badge ${t.review_status === 'RESOLVED' ? 'low' : 'high'}" style="text-transform: uppercase;">${t.review_status || 'PENDING_TRIAGE'}</span></div>
                                <div style="margin-top: 0.25rem;">
                                    <strong>Escalation History:</strong>
                                    <div style="margin-top: 0.5rem; line-height: 1.5; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">
                                        ${escalationHistoryHtml}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- ANALYST FINDINGS -->
                        <div class="surface" style="padding: 1.25rem; border: 1px solid var(--border-primary); border-radius: 8px; box-shadow: none; width: 100%; box-sizing: border-box;">
                            <h3 style="font-size: var(--text-sm); font-weight: 700; margin: 0 0 1rem 0; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.5px;"><i class="fas fa-search"></i> Analyst Findings</h3>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1rem; font-size: var(--text-sm);">
                                <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 6px; border: 1px solid var(--border-primary); box-sizing: border-box;">
                                    <strong style="color: var(--text-primary);"><i class="fas fa-user-graduate"></i> Junior Analyst Notes:</strong>
                                    <p style="margin: 0.5rem 0 0 0; color: var(--text-primary); white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word; line-height: 1.5;">${juniorNotes}</p>
                                </div>
                                <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 6px; border: 1px solid var(--border-primary); box-sizing: border-box;">
                                    <strong style="color: var(--text-primary);"><i class="fas fa-user-shield"></i> Senior Analyst Notes:</strong>
                                    <p style="margin: 0.5rem 0 0 0; color: var(--text-primary); white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word; line-height: 1.5;">${seniorNotes}</p>
                                </div>
                            </div>
                        </div>

                        <!-- FRAUD MANAGER DECISION AREA -->
                        <div class="surface" style="padding: 1.5rem; border-top: 4px solid var(--accent); background: var(--bg-secondary); border-radius: 8px; border-left: 1px solid var(--border-primary); border-right: 1px solid var(--border-primary); border-bottom: 1px solid var(--border-primary); width: 100%; box-sizing: border-box;">
                            <h3 class="font-display" style="margin-bottom: 1rem; color: var(--text-primary); font-size: var(--text-base); text-transform: uppercase; letter-spacing: 0.5px;"><i class="fas fa-gavel"></i> Fraud Manager Decision Area</h3>
                            
                            <div style="margin-bottom: 1.5rem;">
                                <label style="display: block; font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">Justification / Notes (Internal)</label>
                                <textarea id="fm-action-notes" rows="3" placeholder="Detail your final decision justification..." style="width: 100%; padding: 8px; border: 1px solid var(--border-primary); border-radius: 4px; background: white; color: var(--text-primary); box-sizing: border-box; resize: vertical; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${t.manager_justification || ''}</textarea>
                            </div>
                            
                            <div style="margin-bottom: 1.5rem;">
                                <label style="display: block; font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">Manager Resolution Notes (Customer Facing)</label>
                                <textarea id="fm-resolution-notes" rows="3" placeholder="Detail your final decision to the customer..." style="width: 100%; padding: 8px; border: 1px solid var(--border-primary); border-radius: 4px; background: white; color: var(--text-primary); box-sizing: border-box; resize: vertical; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word;">${t.manager_resolution_notes || ''}</textarea>
                            </div>
                            
                            <div style="display: flex; gap: 10px; flex-wrap: wrap;" id="fm-action-buttons">
                                <button class="btn btn-primary" onclick="submitManagerAction('${t.id}', 'APPROVE_BANK_OPS')">Approve For Bank Operations</button>
                                <button class="btn btn-outline" onclick="submitManagerAction('${t.id}', 'SEND_BACK_SENIOR')">Send Back To Senior</button>
                                <button class="btn btn-outline" style="color: var(--severity-high); border-color: var(--severity-high);" onclick="submitManagerAction('${t.id}', 'CLOSE_FALSE_POSITIVE')">Close As False Positive</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        modal.innerHTML = `
            <div class="surface" style="width: 95%; max-width: 800px; max-height: 90vh; overflow-y: auto; padding: 2rem; border-radius: var(--radius-lg); position: relative; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); background: white; border: 1px solid var(--border-primary);">
                <button onclick="closeDetailsModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted); transition: color 0.2s;" onmouseover="this.style.color='var(--severity-high)'" onmouseout="this.style.color='var(--text-muted)'"><i class="fas fa-times"></i></button>
                <h2 class="font-display" style="margin-bottom: 1.5rem; border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem; color: var(--text-primary); display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-list-alt" style="color: var(--accent);"></i> Case File: ${t.id}
                </h2>
                
                <div style="display: flex; flex-wrap: wrap; gap: 1.5rem;">
                    ${t.dispute_id ? disputeSummaryHtml : ''}
                    ${renderBlock('<i class="fas fa-file-invoice-dollar"></i> Transaction Info', tx_details)}
                    ${renderBlock('<i class="fas fa-users"></i> Parties Involved', acc_details)}
                    ${renderBlock('<i class="fas fa-shield-alt"></i> Risk Assessment', risk_details)}
                    
                    ${(() => {
                        if (currentUserProfile && currentUserProfile.role === 'fraud_manager' && (t.review_status === 'CONFIRMED_FRAUD' || t.review_status === 'Confirmed Fraud')) {
                            const checklistHtml = (t.junior_evidence_checklist || []).map(item => `
                                <span style="display: inline-block; background: var(--bg-secondary); padding: 2px 8px; border-radius: var(--radius-sm); margin: 2px; border: 1px solid var(--border-primary); font-size: var(--text-xs);"><i class="fas fa-check" style="color: var(--severity-low); margin-right: 4px;"></i>${item.replace(/_/g, ' ')}</span>
                            `).join('') || '<span class="text-muted" style="font-style: italic;">None recorded</span>';
                            
                            const bo_reqs = [];
                            const auths = t.senior_authorizations || {};
                            if (auths.freeze) bo_reqs.push('Freeze Account');
                            if (auths.sar) bo_reqs.push('File SAR');
                            if (auths.notify) bo_reqs.push('Enhanced KYC / Notify Customer');
                            const recommendedActionsHtml = bo_reqs.map(act => `
                                <span style="display: inline-block; background: var(--bg-secondary); padding: 2px 8px; border-radius: var(--radius-sm); margin: 2px; border: 1px solid var(--border-primary); font-size: var(--text-xs);"><i class="fas fa-gavel" style="color: var(--severity-high); margin-right: 4px;"></i>${act}</span>
                            `).join('') || '<span class="text-muted" style="font-style: italic;">None</span>';

                            let disputeContextHtml = '';
                            if (t.dispute_id) {
                                disputeContextHtml = `
                                    <div class="surface" style="padding: 1.25rem; border: 1px solid var(--border-primary); border-radius: 8px; box-shadow: none; background: var(--bg-secondary); margin-bottom: 1.5rem;">
                                        <h3 style="font-size: var(--text-sm); font-weight: 700; margin-bottom: 1rem; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-balance-scale"></i> Dispute Review Details</h3>
                                        <div style="display: flex; flex-direction: column; gap: 0.75rem; font-size: var(--text-sm);">
                                            <div>
                                                <strong>Customer Description:</strong>
                                                <blockquote style="margin: 0.25rem 0 0 0; padding: 0.5rem 1rem; border-left: 3px solid var(--border-primary); background: var(--bg-primary); font-style: italic;">
                                                    "${t.dispute_description || 'No description provided.'}"
                                                </blockquote>
                                            </div>
                                            <div>
                                                <strong>Junior Analyst Notes:</strong>
                                                <p style="margin: 0.25rem 0 0 0; padding: 0.5rem; background: var(--bg-primary); border-radius: 4px;">
                                                    ${t.analyst_notes || 'No notes provided by junior analyst.'}
                                                </p>
                                            </div>
                                            <div>
                                                <strong>Senior Analyst Notes:</strong>
                                                <p style="margin: 0.25rem 0 0 0; padding: 0.5rem; background: var(--bg-primary); border-radius: 4px;">
                                                    ${t.senior_justification || 'No notes provided by senior analyst.'}
                                                </p>
                                            </div>
                                            <div>
                                                <strong>Recommendations (Senior):</strong><br>
                                                <div style="margin-top: 0.25rem;">${recommendedActionsHtml}</div>
                                            </div>
                                            <div>
                                                <strong>Current Status:</strong> <span class="badge high">${t.review_status || 'CONFIRMED_FRAUD'}</span>
                                            </div>
                                        </div>
                                    </div>
                                `;
                            }

                            return `
                                <div style="flex-basis: 100%; display: flex; flex-direction: column; gap: 1.5rem; margin-top: 1.5rem;">
                                    ${disputeContextHtml}
                                    
                                    ${!t.dispute_id ? `
                                    <!-- Junior Analyst Assessment Details -->
                                    <div class="surface" style="padding: 1.25rem; border: 1px solid var(--border-primary); border-radius: 8px; box-shadow: none;">
                                        <h3 style="font-size: var(--text-sm); font-weight: 700; margin-bottom: 1rem; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-user-graduate"></i> Junior Analyst Investigation Details</h3>
                                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; font-size: var(--text-sm); margin-bottom: 1rem;">
                                            <div><strong>Junior Analyst:</strong> ${t.analyst_name || 'N/A'}</div>
                                            <div><strong>Escalation Time:</strong> ${t.escalation_timestamp || 'N/A'}</div>
                                        </div>
                                        <div style="font-size: var(--text-sm); margin-bottom: 1rem;">
                                            <strong>Evidence Checklist:</strong><br>${checklistHtml}
                                        </div>
                                        <div style="font-size: var(--text-sm); background: var(--bg-secondary); padding: 0.75rem; border-radius: 4px; border: 1px solid var(--border-primary);">
                                            <strong>Junior Notes:</strong>
                                            <p style="margin: 0.25rem 0 0 0; color: var(--text-primary); white-space: pre-wrap; font-size: var(--text-sm);">${t.analyst_notes || 'No notes provided.'}</p>
                                        </div>
                                    </div>

                                    <!-- Senior Analyst Review Details -->
                                    <div class="surface" style="padding: 1.25rem; border: 1px solid var(--border-primary); border-radius: 8px; box-shadow: none;">
                                        <h3 style="font-size: var(--text-sm); font-weight: 700; margin-bottom: 1rem; color: var(--text-primary); border-bottom: 1px solid var(--border-primary); padding-bottom: 0.5rem;"><i class="fas fa-user-shield"></i> Senior Analyst Review Details</h3>
                                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; font-size: var(--text-sm); margin-bottom: 1rem;">
                                            <div><strong>Senior Analyst:</strong> ${t.senior_name || 'Senior Analyst'}</div>
                                            <div><strong>Review Time:</strong> ${t.senior_timestamp || 'N/A'}</div>
                                        </div>
                                        <div style="font-size: var(--text-sm); margin-bottom: 1rem;">
                                            <strong>Recommended Actions:</strong><br>${recommendedActionsHtml}
                                        </div>
                                        <div style="font-size: var(--text-sm); background: var(--bg-secondary); padding: 0.75rem; border-radius: 4px; border: 1px solid var(--border-primary);">
                                            <strong>Senior Notes / Justification:</strong>
                                            <p style="margin: 0.25rem 0 0 0; color: var(--text-primary); white-space: pre-wrap; font-size: var(--text-sm);">${t.senior_justification || 'No justification notes provided.'}</p>
                                        </div>
                                    </div>
                                    ` : ''}

                                    <!-- Fraud Manager Final Approval Form -->
                                    <div class="surface" style="padding: 1.5rem; border-top: 4px solid var(--accent); background: var(--bg-secondary); border-radius: 8px; border-left: 1px solid var(--border-primary); border-right: 1px solid var(--border-primary); border-bottom: 1px solid var(--border-primary);">
                                        <h3 class="font-display" style="margin-bottom: 1rem; color: var(--text-primary); font-size: var(--text-base);">Fraud Manager Final Approval Action</h3>
                                        
                                        <div style="margin-bottom: 1.5rem;">
                                            <label style="display: block; font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">Justification / Notes</label>
                                            <textarea id="fm-action-notes" rows="3" placeholder="Detail your final decision justification..." style="width: 100%; padding: 8px; border: 1px solid var(--border-primary); border-radius: 4px; background: white; color: var(--text-primary);"></textarea>
                                        </div>
                                        
                                        ${t.dispute_id ? `
                                        <div style="margin-bottom: 1.5rem;">
                                            <label style="display: block; font-size: var(--text-sm); font-weight: 600; margin-bottom: 0.5rem; color: var(--text-primary);">Manager Resolution Notes (Customer Facing)</label>
                                            <textarea id="fm-resolution-notes" rows="3" placeholder="Detail your final decision to the customer..." style="width: 100%; padding: 8px; border: 1px solid var(--border-primary); border-radius: 4px; background: white; color: var(--text-primary);"></textarea>
                                        </div>
                                        ` : ''}
                                        
                                        <div style="display: flex; gap: 10px; flex-wrap: wrap;" id="fm-action-buttons">
                                            <button class="btn btn-primary" onclick="submitManagerAction('${t.id}', 'APPROVE_BANK_OPS')">Approve For Bank Operations</button>
                                            <button class="btn btn-outline" onclick="submitManagerAction('${t.id}', 'SEND_BACK_SENIOR')">Send Back To Senior</button>
                                            <button class="btn btn-outline" style="color: var(--severity-high); border-color: var(--severity-high);" onclick="submitManagerAction('${t.id}', 'CLOSE_FALSE_POSITIVE')">Close As False Positive</button>
                                        </div>
                                    </div>
                                </div>
                            `;
                        }
                        return '';
                    })()}
                </div>
            </div>
        `;
    });
}

function closeDetailsModal() {
    const modal = document.getElementById('details-modal');
    if (modal) modal.style.display = 'none';
}

window.submitManagerAction = async function(txnId, action) {
    const notes = document.getElementById('fm-action-notes')?.value || '';
    const resNotes = document.getElementById('fm-resolution-notes')?.value || '';
    const btnContainer = document.getElementById('fm-action-buttons');
    if (!btnContainer) return;
    
    btnContainer.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
    
    try {
        const res = await fetch('/api/transactions/manager_action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                transaction_id: txnId,
                action: action,
                notes: notes,
                manager_resolution_notes: resNotes,
                actor_name: currentUserProfile ? currentUserProfile.full_name : 'Fraud Manager'
            })
        });
        
        if (!res.ok) throw new Error(await res.text());
        
        btnContainer.innerHTML = `<div style="color: var(--severity-low); font-weight: 600;">Action logged successfully!</div>`;
        setTimeout(() => {
            closeDetailsModal();
            fetchAndRenderQueue(document.getElementById('main-content'), 'fraud_manager', 'Assigned tasks', false);
        }, 1500);
    } catch(e) {
        btnContainer.innerHTML = `<div style="color: red;">Error: ${e.message}</div>`;
    }
};

function openAssignModal(txnId) {
    let modal = document.getElementById('assign-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'assign-modal';
        modal.className = 'modal-overlay';
        modal.style.cssText = `
            position: fixed;
            top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0,0,0,0.6);
            backdrop-filter: blur(5px);
            display: flex; align-items: center; justify-content: center;
            z-index: 10000;
        `;
        document.body.appendChild(modal);
    }
    modal.style.display = 'flex';

    modal.innerHTML = `
        <div class="surface" style="width: 90%; max-width: 450px; padding: 2rem; border-radius: var(--radius-lg); position: relative; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.3); background: white; border: 1px solid var(--border-primary);">
            <button onclick="closeAssignModal()" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted); transition: color 0.2s;" onmouseover="this.style.color='var(--severity-high)'" onmouseout="this.style.color='var(--text-muted)'"><i class="fas fa-times"></i></button>
            
            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 1.5rem; border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem;">
                <div style="background: var(--bg-secondary); padding: 12px; border-radius: 50%; color: var(--accent);"><i class="fas fa-user-plus fa-lg"></i></div>
                <div>
                    <h3 class="font-display" style="margin: 0; color: var(--text-primary);">Assign Case</h3>
                    <div style="font-size: var(--text-xs); color: var(--text-muted); margin-top: 4px;">ID: <span class="font-data">${txnId}</span></div>
                </div>
            </div>
            
            <p style="font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: 1.5rem; line-height: 1.5;">Please select an available Junior Analyst to immediately triage and investigate this transaction.</p>
            
            <div style="margin-bottom: 2rem;">
                <label style="display: block; font-size: 11px; text-transform: uppercase; color: var(--text-muted); font-weight: 700; margin-bottom: 8px;">Select Analyst</label>
                <div style="position: relative;">
                    <i class="fas fa-user" style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--text-muted);"></i>
                    <select id="assign-analyst-select" style="padding: 0.75rem 0.75rem 0.75rem 2.5rem; width: 100%; border: 1px solid var(--border-primary); border-radius: 8px; background: var(--bg-secondary); color: var(--text-primary); font-size: var(--text-sm); outline: none; appearance: none; cursor: pointer; font-weight: 500;">
                        <option value="Junior Analyst A">Junior Analyst A</option>
                        <option value="Junior Analyst B">Junior Analyst B</option>
                        <option value="Junior Analyst C">Junior Analyst C</option>
                        <option value="Yasaswini">Yasaswini (Self)</option>
                    </select>
                    <i class="fas fa-chevron-down" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none;"></i>
                </div>
            </div>

            <div style="display: flex; gap: 1rem; justify-content: flex-end;">
                <button class="btn btn-outline" style="padding: 10px 20px; font-size: var(--text-sm); border-radius: 8px; font-weight: 500;" onclick="closeAssignModal()">Cancel</button>
                <button class="btn btn-primary" style="padding: 10px 20px; font-size: var(--text-sm); border-radius: 8px; font-weight: 500; display: flex; align-items: center; gap: 8px;" onclick="submitTransactionAssignment('${txnId}')"><i class="fas fa-check"></i> Confirm Assignment</button>
            </div>
        </div>
    `;
}

function closeAssignModal() {
    const modal = document.getElementById('assign-modal');
    if (modal) modal.style.display = 'none';
}

function renderDisputeApprovalsView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading dispute approvals...</p></div>`;
    
    fetch('/api/disputes/approvals')
        .then(r => r.json())
        .then(res => {
            const data = Array.isArray(res) ? res : (res.data || []);
            if (!data || data.length === 0) {
                container.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                        <h1 class="font-display">Dispute Approvals</h1>
                    </div>
                    <div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">
                        <i class="fas fa-check-circle" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                        <p>No pending dispute approvals.</p>
                    </div>
                `;
                return;
            }
            
            let html = `
                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                    <h1 class="font-display">Dispute Approvals</h1>
                </div>
                <div class="surface" style="padding: 0; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); overflow: hidden;">
                    <div style="overflow-x: auto;">
                        <table class="data-table" style="width: 100%; border-collapse: collapse; border: none; margin: 0;">
                            <thead>
                                <tr>
                                    <th>Dispute ID</th>
                                    <th>Requested Action</th>
                                    <th>Requested By</th>
                                    <th>Timestamp</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
            `;
            
            data.forEach(req => {
                html += `
                    <tr>
                        <td class="font-data">${req.dispute_id}</td>
                        <td><span style="background: var(--bg-secondary); padding: 4px 8px; border-radius: 4px;">${req.action}</span></td>
                        <td>${req.analyst}</td>
                        <td class="font-data">${new Date(req.timestamp).toLocaleString()}</td>
                        <td><span class="badge" style="background: #F59E0B; color: white;">${req.status}</span></td>
                        <td>
                            <button class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs);" onclick="approveDisputeAction('${req.dispute_id}', '${req.action}', 'APPROVED')">Approve</button>
                            <button class="btn btn-outline" style="padding: 0.35rem 0.75rem; font-size: var(--text-xs); margin-left: 0.5rem;" onclick="approveDisputeAction('${req.dispute_id}', '${req.action}', 'REJECTED')">Reject</button>
                        </td>
                    </tr>
                `;
            });
            
            html += `
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            
            container.innerHTML = html;
        })
        .catch(err => {
            console.error("Error loading dispute approvals:", err);
            container.innerHTML = `<div style="padding: 2rem; text-align: center; color: var(--severity-high);">Error loading dispute approvals.</div>`;
        });
}

async function approveDisputeAction(disputeId, action, decision) {
    try {
        const res = await fetch('/api/disputes/approve', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ 
                dispute_id: disputeId, 
                action: action, 
                decision: decision,
                analyst_name: currentUserProfile.full_name
            })
        });
        if (!res.ok) throw new Error("API failed");
        alert(`Dispute action ${decision.toLowerCase()} successfully.`);
        renderDisputeApprovalsView(document.getElementById('main-content'));
    } catch (e) {
        alert("Error: " + e.message);
    }
}

async function submitTransactionAssignment(txnId) {
    const analystSelect = document.getElementById('assign-analyst-select');
    if (!analystSelect) return;
    const analystName = analystSelect.value;
    
    try {
        const res = await fetch('/api/transactions/assign', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                transaction_id: txnId,
                analyst_name: analystName,
                assigned_by: currentUserProfile ? (currentUserProfile.full_name || currentUserProfile.username) : 'Fraud Manager'
            })
        });
        
        if (!res.ok) throw new Error("Assignment failed: " + res.statusText);
        const data = await res.json();
        
        closeAssignModal();
        alert(`Successfully assigned transaction ${txnId} to ${analystName}`);
        
        // Refresh active views
        if (typeof currentView !== 'undefined') {
            if (currentView === 'fm_alltxns') {
                renderManagerAllTxnsView(document.getElementById('main-content'));
            } else if (currentView === 'fm_highrisk') {
                renderManagerHighRiskTxnsView(document.getElementById('main-content'));
            } else if (currentView === 'fm_dashboard' || currentView === 'fm_assigned') {
                navigate(currentView);
            }
        } else {
            location.reload();
        }
    } catch (err) {
        alert("Error assigning transaction: " + err.message);
    }
}

window.openExplainModal = openExplainModal;
window.closeExplainModal = closeExplainModal;
window.openDetailsModal = openDetailsModal;
window.closeDetailsModal = closeDetailsModal;
window.openAssignModal = openAssignModal;
window.closeAssignModal = closeAssignModal;
window.submitTransactionAssignment = submitTransactionAssignment;


window.switchAssignmentTab = function(tab, role) {
    currentAssignmentTab = tab;
    const mainContent = document.getElementById('main-content');
    fetchAndRenderQueue(mainContent, role, 'Assigned transactions', false);
};

window.claimTransaction = async function(id) {
    if (!currentUserProfile || !currentUserProfile.full_name) return;
    try {
        const res = await fetch('/api/transactions/claim', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                transaction_id: id,
                analyst_name: currentUserProfile.full_name
            })
        });
        if (!res.ok) {
            const err = await res.json();
            alert("Could not claim case: " + err.detail);
        } else {
            currentAssignmentTab = 'mine';
            const mainContent = document.getElementById('main-content');
            fetchAndRenderQueue(mainContent, 'junior_analyst', 'Assigned transactions', false);
        }
    } catch (e) {
        console.error("Claim error:", e);
    }
};


function renderBankOpsDisputesView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading Dispute Actions...</p></div>`;
    
    fetch('/api/disputes/queue?role=bank_operations')
        .then(r => r.json())
        .then(res => {
            const data = Array.isArray(res.data) ? res.data : [];
            
            if (data.length === 0) {
                container.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                        <h1 class="font-display">Dispute Actions</h1>
                    </div>
                    <div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">
                        <i class="fas fa-balance-scale" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                        <p>No pending dispute actions.</p>
                    </div>
                `;
                return;
            }
            
            let html = `
                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2rem;">
                    <h1 class="font-display">Dispute Actions</h1>
                </div>
                <div class="surface" style="padding: 0; border-radius: var(--radius-lg); border: 1px solid var(--border-primary); overflow: hidden;">
                    <table class="data-table" style="width: 100%; border-collapse: collapse;">
                        <thead style="background: var(--bg-secondary);">
                            <tr>
                                <th style="padding: 1rem; text-align: left; font-weight: 600; border-bottom: 1px solid var(--border-primary);">Dispute ID</th>
                                <th style="padding: 1rem; text-align: left; font-weight: 600; border-bottom: 1px solid var(--border-primary);">Transaction ID</th>
                                <th style="padding: 1rem; text-align: left; font-weight: 600; border-bottom: 1px solid var(--border-primary);">Customer</th>
                                <th style="padding: 1rem; text-align: left; font-weight: 600; border-bottom: 1px solid var(--border-primary);">Amount</th>
                                <th style="padding: 1rem; text-align: left; font-weight: 600; border-bottom: 1px solid var(--border-primary);">Status</th>
                                <th style="padding: 1rem; text-align: left; font-weight: 600; border-bottom: 1px solid var(--border-primary);">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
            `;
            
            data.forEach(d => {
                html += `
                    <tr style="border-bottom: 1px solid var(--border-primary);">
                        <td style="padding: 1rem;">${d.dispute_id}</td>
                        <td style="padding: 1rem;">${d.transaction_id}</td>
                        <td style="padding: 1rem;">${d.customer_name}</td>
                        <td style="padding: 1rem;">₹${parseFloat(d.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        <td style="padding: 1rem;"><span class="badge" style="background: var(--severity-high); color: white;">${d.status}</span></td>
                        <td style="padding: 1rem;">
                            <button class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: 0.85rem;" onclick="executeBankDisputeAction('${d.dispute_id}')">Execute Freeze</button>
                        </td>
                    </tr>
                `;
            });
            
            html += `
                        </tbody>
                    </table>
                </div>
            `;
            
            container.innerHTML = html;
        })
        .catch(err => {
            container.innerHTML = `
                <div style="padding: 3rem; text-align: center; color: var(--severity-high);">
                    <i class="fas fa-exclamation-triangle" style="font-size: 3rem; margin-bottom: 1rem;"></i>
                    <p>Error loading dispute actions.</p>
                </div>
            `;
        });
}

window.executeBankDisputeAction = async function(disputeId) {
    if (!confirm('Are you sure you want to execute the account freeze for this dispute?')) {
        return;
    }
    
    try {
        const res = await fetch('/api/disputes/bank-action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dispute_id: disputeId, action: 'Freeze Account', analyst_name: 'Bank Operations' })
        });
        const result = await res.json();
        
        if (result.status === 'success') {
            alert('Account freeze executed successfully! Dispute resolved.');
            renderBankOpsDisputesView(document.getElementById('main-content'));
        } else {
            alert('Error executing action: ' + (result.detail || 'Unknown error'));
        }
    } catch (err) {
        console.error(err);
        alert('Error executing action');
    }
};

function renderBankOpsApprovalsView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading Approvals...</p></div>`;
    
    fetch('/api/bank-ops/approvals')
        .then(r => r.json())
        .then(data => {
            let html = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                <h2 style="font-size: 1.5rem; font-weight: 600; color: var(--text-primary);">Bank Ops Action Approvals</h2>
            </div>
            `;
            
            if (data.length === 0) {
                html += `<div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">No pending Bank Ops requests.</div>`;
            } else {
                html += `<div class="table-container" style="overflow-x:auto;"><table class="data-table">
                    <thead>
                        <tr>
                            <th>Transaction ID</th>
                            <th>Requested Action</th>
                            <th>Status</th>
                            <th>Timestamp</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                `;
                
                data.forEach(req => {
                    const actionBadgeMap = {
                        'Request Freeze Accounts': 'bg-red-100 text-red-800',
                        'Request File SAR': 'bg-purple-100 text-purple-800',
                        'Request Escalate to FIU': 'bg-orange-100 text-orange-800'
                    };
                    const badgeClass = actionBadgeMap[req.action] || 'bg-blue-100 text-blue-800';
                    
                    html += `
                        <tr>
                            <td class="font-data">${req.transaction_id}</td>
                            <td><span class="badge ${badgeClass}" style="padding: 0.25rem 0.5rem; border-radius: 4px; font-size: 0.75rem; font-weight: 600;">${req.action}</span></td>
                            <td><span style="color: var(--accent-orange); font-weight: 500; font-size: 0.85rem;">${req.status}</span></td>
                            <td class="font-data" style="font-size: 0.85rem; color: var(--text-muted);">${new Date(req.timestamp).toLocaleString()}</td>
                            <td>
                                <button class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;" onclick="approveBankOpsAction('${req.transaction_id}', '${req.action}', 'APPROVED')">Approve</button>
                                <button class="btn btn-outline" style="padding: 0.35rem 0.75rem; font-size: 0.8rem; margin-left: 0.5rem;" onclick="approveBankOpsAction('${req.transaction_id}', '${req.action}', 'REJECTED')">Reject</button>
                            </td>
                        </tr>
                        <tr style="background: var(--bg-dark);">
                            <td colspan="5" style="padding: 1rem; border-bottom: 2px solid var(--border-color);">
                                <div style="display: flex; gap: 2rem;">
                                    <div style="flex: 1;">
                                        <div style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem;">Junior Analyst Notes</div>
                                        <div style="font-size: 0.85rem; color: var(--text-main); font-style: italic;">"${req.junior_justification || 'No notes provided'}"</div>
                                    </div>
                                    <div style="flex: 1;">
                                        <div style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem;">Senior Analyst Notes</div>
                                        <div style="font-size: 0.85rem; color: var(--text-main); font-style: italic;">"${req.senior_justification || 'No notes provided'}"</div>
                                    </div>
                                    <div style="flex: 1;">
                                        <div style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem;">Approval Chain</div>
                                        <div style="font-size: 0.8rem; color: var(--text-main); font-family: monospace;">${req.approval_chain || 'None'}</div>
                                    </div>
                                </div>
                            </td>
                        </tr>
                    `;
                });
                
                html += `</tbody></table></div>`;
            }
            container.innerHTML = html;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading approvals: ${e.message}</div>`;
        });
}

window.approveBankOpsAction = async function(txnId, action, decision) {
    if (!confirm(`Are you sure you want to ${decision} the request for '${action}'?`)) return;
    
    try {
        const res = await fetch('/api/bank-ops/approve', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ transaction_id: txnId, action: action, decision: decision })
        });
        if (!res.ok) throw new Error('API request failed');
        renderBankOpsApprovalsView(document.getElementById('main-content'));
    } catch (e) {
        alert('Failed to approve/reject: ' + e.message);
    }
};

function renderBankOpsFrozenView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading Frozen Accounts...</p></div>`;
    
    fetch('/api/transactions')
        .then(r => r.json())
        .then(data => {
            const frozen = data.filter(t => t.final_decision === 'ACCOUNT_FROZEN' || t.state === 'ACCOUNT_HELD' || t.review_status === 'ACCOUNT_HELD' || (t.final_decision === 'ACCOUNT_FROZEN' && t.review_status === 'RESOLVED'));
            
            if (frozen.length === 0) {
                container.innerHTML = `
                    <h1 class="font-display" style="margin-bottom: 2rem;">Frozen Accounts Ledger</h1>
                    <div class="surface" style="padding: 3rem; text-align: center; color: var(--text-muted);">
                        <i class="fas fa-lock-open fa-3x" style="margin-bottom: 1rem; opacity: 0.2;"></i>
                        <p>No accounts are currently frozen.</p>
                    </div>
                `;
                return;
            }
            
            let rowsHtml = frozen.map(req => `
                <tr>
                    <td class="font-data">${req.id || req.transaction_id}</td>
                    <td>${req.customer_name || 'Unknown'}</td>
                    <td class="font-data">$${req.amount || 0}</td>
                    <td><span style="background: #FECACA; color: #991B1B; padding: 4px 8px; border-radius: 4px; font-weight: bold; font-size: 0.85rem;"><i class="fas fa-lock"></i> Frozen</span></td>
                </tr>
            `).join('');
            
            container.innerHTML = `
                <h1 class="font-display" style="margin-bottom: 2rem;">Frozen Accounts Ledger</h1>
                <div class="surface" style="padding: 0; margin-bottom: 1.5rem;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Transaction ID</th>
                                <th>Customer</th>
                                <th>Amount</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading frozen accounts: ${e.message}</div>`;
        });
}


function renderJuniorApprovalsView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading Junior Requests...</p></div>`;
    
    fetch('/api/junior-requests')
        .then(r => r.json())
        .then(data => {
            let html = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                <h2 style="font-size: 1.5rem; font-weight: 600; color: var(--text-primary);">Junior Analyst Requests</h2>
            </div>
            `;
            
            if (data.length === 0) {
                html += `<div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">No pending requests from Junior Analysts.</div>`;
            } else {
                html += `<div class="table-container" style="overflow-x:auto;"><table class="data-table">
                    <thead>
                        <tr>
                            <th>Transaction ID</th>
                            <th>Analyst</th>
                            <th>Requested Action</th>
                            <th>Status</th>
                            <th>Timestamp</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                `;
                
                data.forEach(req => {
                    const actionBadgeMap = {
                        'request_phone_call': 'bg-blue-100 text-blue-800',
                        'recommend_sar': 'bg-purple-100 text-purple-800',
                        'request_notification': 'bg-orange-100 text-orange-800'
                    };
                    const badgeClass = actionBadgeMap[req.action] || 'bg-gray-100 text-gray-800';
                    const displayAction = req.action.replace(/_/g, ' ').toUpperCase();
                    
                    html += `
                        <tr>
                            <td class="font-data">${req.transaction_id}</td>
                            <td>${req.analyst}</td>
                            <td><span class="badge ${badgeClass}" style="padding: 0.25rem 0.5rem; border-radius: 4px; font-size: 0.75rem; font-weight: 600;">${displayAction}</span></td>
                            <td><span style="color: var(--accent-orange); font-weight: 500; font-size: 0.85rem;">${req.status}</span></td>
                            <td class="font-data" style="font-size: 0.85rem; color: var(--text-muted);">${new Date(req.timestamp).toLocaleString()}</td>
                            <td>
                                <button class="btn btn-primary" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;" onclick="approveJuniorAction('${req.transaction_id}', '${req.action}', 'APPROVED')">Approve</button>
                                <button class="btn btn-outline" style="padding: 0.35rem 0.75rem; font-size: 0.8rem; margin-left: 0.5rem;" onclick="approveJuniorAction('${req.transaction_id}', '${req.action}', 'REJECTED')">Reject</button>
                            </td>
                        </tr>
                    `;
                });
                
                html += `</tbody></table></div>`;
            }
            container.innerHTML = html;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading junior requests: ${e.message}</div>`;
        });
}

window.approveJuniorAction = async function(txnId, action, decision) {
    if (!confirm(`Are you sure you want to ${decision} the ${action} request?`)) return;
    
    try {
        const res = await fetch('/api/junior-requests/approve', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ transaction_id: txnId, action: action, decision: decision })
        });
        if (!res.ok) throw new Error('API request failed');
        renderJuniorApprovalsView(document.getElementById('main-content'));
    } catch (e) {
        alert('Failed to approve/reject: ' + e.message);
    }
};



// DISPUTE RESOLUTION VIEWS
window.renderDisputeResolutionView = function(container, isSenior = false) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading Disputes...</p></div>`;
    
    fetch('/api/disputes/queue?role=' + (currentUserProfile?.role === 'fraud_manager' ? 'fraud_manager' : (isSenior ? 'senior_analyst' : 'junior_analyst')) + '&username=' + (currentUserProfile?.full_name || ''))
        .then(r => r.json())
        .then(res => {
            const disputes = (res.data || []);
            let html = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                <h2 style="font-size: 1.5rem; font-weight: 600; color: var(--text-primary);">Customer Disputes</h2>
            </div>
            `;
            if (disputes.length === 0) {
                html += `<div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">No active disputes found.</div>`;
            } else {
                html += `<div style="display: flex; flex-direction: column; gap: 1rem;">`;
                disputes.forEach(d => {
                    const isUnassigned = d.status === 'Unassigned';
                    const showClaimButton = !isSenior && isUnassigned;
                    const buttonText = isSenior ? 'INVESTIGATE' : (showClaimButton ? 'Claim Dispute' : 'Resolve Dispute');
                    const buttonAction = isSenior ? `investigateDispute('${d.dispute_id}', '${d.transaction_id}')` : (showClaimButton ? `claimDispute('${d.dispute_id}')` : `renderDisputeResolutionForm('${d.dispute_id}', ${isSenior})`);
                    
                    html += `
                    <div class="surface" style="padding: 1.5rem;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 1rem;">
                            <div>
                                <h3 style="font-size: 1.1rem; font-weight: 600;">Dispute #${d.dispute_id}</h3>
                                <div style="font-size: 0.85rem; color: var(--text-muted);">Transaction: ${d.transaction_id}</div>
                                <div style="font-size: 0.85rem; color: var(--text-muted);">Customer: ${d.customer_name} | Amount: $${d.amount}</div>
                            </div>
                            <div class="badge" style="background: ${isUnassigned ? 'var(--severity-high)' : 'var(--bg-secondary)'}; color: ${isUnassigned ? 'white' : 'var(--text-primary)'};">${d.status}</div>
                        </div>
                        <button class="btn btn-primary" onclick="${buttonAction}">${buttonText}</button>
                    </div>`;
                });
                html += `</div>`;
            }
            container.innerHTML = html;
        });
};

window.investigateDispute = function(disputeId, transactionId) {
    const container = document.getElementById('main-content');
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading workspace...</p></div>`;
    
    fetch(`/api/transactions/${transactionId}`)
        .then(r => r.json())
        .then(txn => {
            window.currentInvestigatingCase = {
                id: transactionId,
                dispute_id: disputeId,
                amount: txn.amount,
                state: txn.review_status || txn.state || 'OPEN',
                score: txn.risk_score || 0,
                severity: txn.risk_score >= 70 ? 'High' : (txn.risk_score >= 40 ? 'Medium' : 'Low')
            };
            
            if (currentUserProfile.role === 'senior_analyst' || currentUserProfile.role === 'fraud_manager') {
                const backView = currentUserProfile.role === 'fraud_manager' ? 'fm_disputes' : 'sa_disputes';
                navigate(backView);
                renderSeniorEscalationDetail(document.getElementById('main-content'), transactionId, backView);
            } else {
                navigate('ja_workspace');
            }
        });
};

window.renderDisputeResolutionForm = function(disputeId, isSenior = false) {
    const container = document.getElementById('main-content');
    
    // Different options for Senior Analyst reviewing escalated requests
    const decisionOptions = isSenior ? `
                <option value="Approve Block Account">Approve Block Account (Forward to Bank Operations)</option>
                <option value="Reject Block Account">Reject Block Account (Customer Not Liable)</option>
    ` : `
                <option value="Reject Dispute">Reject Dispute (Customer Liable)</option>
                <option value="Block Account">Block Account (requires senior approval)</option>
    `;
    
    const html = `
    <div style="max-width: 800px; margin: 0 auto;">
        <button class="btn btn-outline" style="margin-bottom: 1rem;" onclick="renderDisputeResolutionView(document.getElementById('main-content'), ${isSenior})"><i class="fas fa-arrow-left"></i> Back to Disputes</button>
        <h2 class="font-display" style="margin-bottom: 1.5rem;">Resolve Dispute: ${disputeId}</h2>
        
        <div class="surface" style="padding: 1.5rem; margin-bottom: 1.5rem;">
            <h3 style="font-size: var(--text-base); margin-bottom: 1rem;">Resolution Decision</h3>
            <select id="dispute-decision" style="width: 100%; padding: 8px; margin-bottom: 1rem; border: 1px solid var(--border-primary); border-radius: 4px;">
                ${decisionOptions}
            </select>
            
            <textarea id="dispute-notes" rows="4" style="width: 100%; padding: 8px; border: 1px solid var(--border-primary); border-radius: 4px;" placeholder="Provide detailed resolution justification..."></textarea>
        </div>
        
        <div id="dispute-action-container">
            <button class="btn btn-primary" onclick="submitDisputeResolution('${disputeId}')">Submit Resolution</button>
        </div>
    </div>
    `;
    container.innerHTML = html;
};

window.submitDisputeResolution = async function(disputeId) {
    const decision = document.getElementById('dispute-decision').value;
    const notes = document.getElementById('dispute-notes').value;
    
    if (!notes) {
        alert('Please provide justification notes.');
        return;
    }
    
    try {
        const res = await fetch('/api/disputes/action', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                dispute_id: disputeId,
                decision: decision,
                notes: notes,
                analyst_name: currentUserProfile?.full_name || 'Junior Analyst'
            })
        });
        if (!res.ok) throw new Error('API Error');
        alert('Dispute resolution submitted successfully.');
        renderDisputeResolutionView(document.getElementById('main-content'));
    } catch(e) {
        alert('Error: ' + e.message);
    }
};

// PERFORMANCE METRICS VIEW
function renderSeniorPerformanceMetricsView(container) {
    container.innerHTML = `<div style="text-align:center; padding: 3rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Loading Metrics...</p></div>`;
    
    fetch('/api/senior/metrics')
        .then(r => r.json())
        .then(res => {
            if (res.status !== 'success') throw new Error(res.message || 'Failed to load metrics');
            const data = res.data;
            
            let html = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                <h2 style="font-size: 1.5rem; font-weight: 600; color: var(--text-primary);">Junior Performance Metrics</h2>
            </div>
            `;
            
            if (data.length === 0) {
                html += `<div class="surface" style="padding: 2rem; text-align: center; color: var(--text-muted);">No metrics data available yet.</div>`;
            } else {
                html += `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem;">`;
                
                data.forEach(metric => {
                    const accuracyColor = metric.accuracy >= 90 ? 'green' : metric.accuracy >= 70 ? 'orange' : 'red';
                    
                    html += `
                    <div class="surface" style="padding: 1.5rem;">
                        <div style="display: flex; align-items: center; margin-bottom: 1rem;">
                            <div style="width: 40px; height: 40px; border-radius: 50%; background: var(--bg-secondary); display: flex; align-items: center; justify-content: center; font-weight: 600; color: var(--accent); margin-right: 1rem;">
                                ${metric.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                                <div style="font-weight: 600; font-size: 1.1rem;">${metric.name}</div>
                                <div style="font-size: 0.8rem; color: var(--text-muted);">Junior Analyst</div>
                            </div>
                        </div>
                        
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.5rem;">
                            <div style="background: var(--bg-secondary); padding: 0.75rem; border-radius: 6px; text-align: center;">
                                <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600; margin-bottom: 0.25rem;">Total Cases</div>
                                <div style="font-size: 1.5rem; font-weight: 700; color: var(--text-primary);">${metric.total_cases}</div>
                            </div>
                            <div style="background: var(--bg-secondary); padding: 0.75rem; border-radius: 6px; text-align: center;">
                                <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600; margin-bottom: 0.25rem;">Escalations</div>
                                <div style="font-size: 1.5rem; font-weight: 700; color: var(--text-primary);">${metric.escalated_cases}</div>
                            </div>
                        </div>
                        
                        <div style="margin-bottom: 1rem;">
                            <div style="display: flex; justify-content: space-between; font-size: 0.8rem; font-weight: 600; margin-bottom: 0.25rem;">
                                <span>Recommendation Accuracy</span>
                                <span style="color: ${accuracyColor};">${metric.accuracy}%</span>
                            </div>
                            <div style="height: 6px; background: var(--bg-secondary); border-radius: 3px; overflow: hidden;">
                                <div style="height: 100%; width: ${metric.accuracy}%; background: ${accuracyColor};"></div>
                            </div>
                            <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 0.25rem;">
                                ${metric.overrides} overrides out of ${metric.escalated_cases} escalated cases
                            </div>
                        </div>
                        
                        <div>
                            <div style="display: flex; justify-content: space-between; font-size: 0.8rem; font-weight: 600; margin-bottom: 0.25rem;">
                                <span>Avg Confidence Level</span>
                                <span>${metric.avg_confidence}%</span>
                            </div>
                            <div style="height: 6px; background: var(--bg-secondary); border-radius: 3px; overflow: hidden;">
                                <div style="height: 100%; width: ${metric.avg_confidence}%; background: var(--accent);"></div>
                            </div>
                        </div>
                    </div>
                    `;
                });
                
                html += `</div>`;
            }
            container.innerHTML = html;
        })
        .catch(e => {
            container.innerHTML = `<div style="color: var(--severity-high);">Error loading metrics: ${e.message}</div>`;
        });
}

window.openAssignDisputeModal = function(disputeId) {
    let modal = document.getElementById('assign-dispute-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'assign-dispute-modal';
        modal.className = 'modal-overlay';
        modal.style.cssText = `
            position: fixed;
            top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0,0,0,0.6);
            backdrop-filter: blur(5px);
            display: flex; align-items: center; justify-content: center;
            z-index: 10000;
        `;
        document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="surface" style="width: 90%; max-width: 450px; padding: 2rem; border-radius: var(--radius-lg); position: relative; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.3); background: white; border: 1px solid var(--border-primary);">
            <button onclick="document.getElementById('assign-dispute-modal').style.display='none'" style="position: absolute; top: 1.5rem; right: 1.5rem; border: none; background: none; font-size: 1.25rem; cursor: pointer; color: var(--text-muted); transition: color 0.2s;" onmouseover="this.style.color='var(--severity-high)'" onmouseout="this.style.color='var(--text-muted)'"><i class="fas fa-times"></i></button>
            
            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 1.5rem; border-bottom: 1px solid var(--border-primary); padding-bottom: 1rem;">
                <div style="background: var(--bg-secondary); padding: 12px; border-radius: 50%; color: var(--accent);"><i class="fas fa-user-plus fa-lg"></i></div>
                <div>
                    <h3 class="font-display" style="margin: 0; color: var(--text-primary);">Assign Dispute</h3>
                    <div style="font-size: var(--text-xs); color: var(--text-muted); margin-top: 4px;">ID: <span class="font-data">${disputeId}</span></div>
                </div>
            </div>
            
            <p style="font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: 1.5rem; line-height: 1.5;">Please select an assignment role to investigate this dispute.</p>
            
            <div style="margin-bottom: 2rem;">
                <label style="display: block; font-size: 11px; text-transform: uppercase; color: var(--text-muted); font-weight: 700; margin-bottom: 8px;">Select Assignment Role</label>
                <div style="position: relative;">
                    <i class="fas fa-user" style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--text-muted);"></i>
                    <select id="assign-dispute-analyst-select" style="padding: 0.75rem 0.75rem 0.75rem 2.5rem; width: 100%; border: 1px solid var(--border-primary); border-radius: 8px; background: var(--bg-secondary); color: var(--text-primary); font-size: var(--text-sm); outline: none; appearance: none; cursor: pointer; font-weight: 500;">
                        <option value="Junior Analyst">Junior Analyst</option>
                        <option value="Senior Analyst">Senior Analyst</option>
                    </select>
                    <i class="fas fa-chevron-down" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none;"></i>
                </div>
            </div>

            <div style="display: flex; gap: 1rem; justify-content: flex-end;">
                <button class="btn btn-outline" style="padding: 10px 20px; font-size: var(--text-sm); border-radius: 8px; font-weight: 500;" onclick="document.getElementById('assign-dispute-modal').style.display='none'">Cancel</button>
                <button class="btn btn-primary" style="padding: 10px 20px; font-size: var(--text-sm); border-radius: 8px; font-weight: 500; display: flex; align-items: center; gap: 8px;" onclick="submitDisputeAssignment('${disputeId}')"><i class="fas fa-check"></i> Confirm Assignment</button>
            </div>
        </div>
    `;
};

window.submitDisputeAssignment = async function(disputeId) {
    const analystName = document.getElementById('assign-dispute-analyst-select').value;
    try {
        const res = await fetch('/api/disputes/claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dispute_id: disputeId, analyst_name: analystName })
        });
        if (!res.ok) throw new Error("Assignment failed");
        document.getElementById('assign-dispute-modal').style.display = 'none';
        alert(`Successfully assigned dispute ${disputeId} to ${analystName}`);
        renderDisputesQueueView(document.getElementById('main-content'), 'Customer Disputes');
    } catch (err) {
        alert("Error assigning dispute: " + err.message);
    }
};
