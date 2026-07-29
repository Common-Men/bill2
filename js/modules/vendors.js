/**
 * Blade Master - Welding Partner / Vendor Management Module
 * Manages outsourced welding partners, records vendor costs, payments, and balances.
 */

class VendorsModule {
    constructor() {
        this.vendors = [];
        this.vendorTransactions = [];
        this.isSaving = false;
    }

    async init() {
        await this.loadVendors();
        this.bindEvents();
    }

    // Load Vendors & Vendor Transactions from IndexedDB
    async loadVendors() {
        try {
            this.vendors = await window.db.getAll('vendors');
            this.vendorTransactions = await window.db.getAll('vendor_transactions');
            this.renderVendorList(this.vendors);
            this.populateVendorDropdowns();
        } catch (e) {
            console.error('[VendorsModule] Error loading vendors data:', e);
        }
    }

    bindEvents() {
        // Search Input
        const searchInput = document.getElementById('vendorSearchInput');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                const query = e.target.value.toLowerCase().trim();
                const filtered = this.vendors.filter(v => 
                    v.name.toLowerCase().includes(query) || 
                    v.mobile.includes(query) ||
                    (v.address && v.address.toLowerCase().includes(query))
                );
                this.renderVendorList(filtered);
            });
        }

        // Open Add Vendor Modal
        const btnAddVendor = document.getElementById('btnOpenAddVendorModal');
        if (btnAddVendor) {
            btnAddVendor.addEventListener('click', () => {
                const form = document.getElementById('vendorForm');
                if (form) form.reset();
                const idInput = document.getElementById('vndFormId');
                if (idInput) idInput.value = '';
                const title = document.getElementById('modalVendorTitle');
                if (title) title.textContent = 'Add Welding Partner';
                window.openModal('modalVendor');
            });
        }

        // Open Record Vendor Txn / Payment Modal
        const btnVendorTxn = document.getElementById('btnOpenVendorTxnModal');
        if (btnVendorTxn) {
            btnVendorTxn.addEventListener('click', () => {
                this.openVendorPayModal('');
            });
        }

        // Handle Vendor selection change in Txn modal
        const vTxnVendorSelect = document.getElementById('vTxnVendorSelect');
        if (vTxnVendorSelect) {
            vTxnVendorSelect.addEventListener('change', (e) => {
                this.updateVendorBalDisplay(e.target.value);
            });
        }

        // Add/Edit Vendor Form Submission
        const vendorForm = document.getElementById('vendorForm');
        if (vendorForm) {
            vendorForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleSaveVendor();
            });
        }

        // Record Vendor Txn / Settlement Form Submission
        const vTxnForm = document.getElementById('vendorTxnForm');
        if (vTxnForm) {
            vTxnForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleSaveVendorTxn();
            });
        }
    }

    // Calculate metrics per vendor
    getVendorStats(vendorId) {
        const txns = this.vendorTransactions.filter(t => t.vendorId === vendorId);
        let totalBlades = 0;
        let totalCost = 0;
        let totalPaid = 0;

        txns.forEach(t => {
            totalBlades += Number(t.bladeQuantity || 0);
            totalCost += Number(t.totalCost || 0);
            totalPaid += Number(t.amountPaid || 0);
        });

        const pendingBalance = totalCost - totalPaid;
        return {
            totalBlades,
            totalCost,
            totalPaid,
            pendingBalance,
            txns
        };
    }

    // Render Vendor Cards Grid
    renderVendorList(list) {
        const container = document.getElementById('vendorList');
        if (!container) return;

        if (!list || list.length === 0) {
            container.innerHTML = `<div class="empty-state">No welding partners found. Click "Add Welding Partner" to create one.</div>`;
            return;
        }

        container.innerHTML = list.map(v => {
            const stats = this.getVendorStats(v.id);
            const pendBal = stats.pendingBalance;
            const balClass = pendBal > 0 ? 'text-warning' : (pendBal < 0 ? 'text-success' : 'text-accent');
            const balLabel = pendBal > 0 ? 'Pending Payment (You Owe)' : (pendBal < 0 ? 'Advance Paid' : 'Clear');

            return `
                <div class="cust-card">
                    <div class="cust-card-header">
                        <div>
                            <div class="cust-name">${this.escapeHtml(v.name)}</div>
                            <div class="cust-id">${v.id}</div>
                        </div>
                        <span class="sync-badge ${v.syncStatus === 'SYNCED' ? 'synced' : 'pending'}">
                            ${v.syncStatus === 'SYNCED' ? 'Synced ✅' : 'Pending Sync ⏳'}
                        </span>
                    </div>

                    <div class="cust-mobile">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                        <span>${v.mobile}</span>
                    </div>

                    ${v.address ? `<div class="cust-mobile" style="font-size:0.8rem; color:var(--text-dim);">${this.escapeHtml(v.address)}</div>` : ''}

                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem; margin-top:0.5rem; font-size:0.85rem;">
                        <div>Blades Welded: <strong>${stats.totalBlades}</strong></div>
                        <div>Total Cost: <strong>₹${stats.totalCost}</strong></div>
                    </div>

                    <div class="cust-bal-box" style="margin-top:0.5rem;">
                        <span>Balance (${balLabel}):</span>
                        <span class="cust-bal-amount ${balClass}">₹${Math.abs(pendBal)}</span>
                    </div>

                    <div class="cust-card-actions">
                        <button class="btn btn-secondary btn-vnd-history" data-id="${v.id}">
                            History
                        </button>
                        <button class="btn btn-primary btn-vnd-pay" data-id="${v.id}">
                            + Settle / Pay
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        // Attach event handlers
        container.querySelectorAll('.btn-vnd-history').forEach(btn => {
            btn.addEventListener('click', () => this.showVendorHistoryModal(btn.dataset.id));
        });

        container.querySelectorAll('.btn-vnd-pay').forEach(btn => {
            btn.addEventListener('click', () => this.openVendorPayModal(btn.dataset.id));
        });
    }

    // Save Vendor Form Handler
    async handleSaveVendor() {
        if (this.isSaving) return;
        this.isSaving = true;

        const form = document.getElementById('vendorForm');
        const submitBtn = form ? form.querySelector('button[type="submit"]') : null;

        try {
            if (submitBtn) submitBtn.disabled = true;

            const idInput = document.getElementById('vndFormId');
            const nameInput = document.getElementById('vndFormName');
            const mobileInput = document.getElementById('vndFormMobile');
            const addressInput = document.getElementById('vndFormAddress');
            const notesInput = document.getElementById('vndFormNotes');

            const isEdit = Boolean(idInput.value);
            const vndId = isEdit ? idInput.value : window.apiService.generateVendorId();

            const vendorRecord = {
                id: vndId,
                name: nameInput.value.trim(),
                mobile: mobileInput.value.trim(),
                address: addressInput.value.trim(),
                notes: notesInput.value.trim(),
                status: 'ACTIVE',
                createdDate: new Date().toISOString(),
                syncStatus: 'PENDING_SYNC'
            };

            // 1. Save to local DB
            await window.db.put('vendors', vendorRecord);

            // 2. Add to Sync Queue
            await window.db.addToSyncQueue('vendor', isEdit ? 'UPDATE' : 'CREATE', vendorRecord);

            if (form) form.reset();
            window.closeModal('modalVendor');
            window.showToast(`Welding Partner ${vendorRecord.name} saved successfully!`, 'success');

            await this.loadVendors();
            if (window.dashboardModule) await window.dashboardModule.loadStats();
            window.apiService.syncPendingData();
        } catch (err) {
            console.error('[VendorsModule] Error saving vendor:', err);
            window.showToast('Failed to save welding partner. Please try again.', 'error');
        } finally {
            this.isSaving = false;
            if (submitBtn) submitBtn.disabled = false;
        }
    }

    // Open Payment / Work Log Modal
    openVendorPayModal(vendorId) {
        const form = document.getElementById('vendorTxnForm');
        if (form) form.reset();

        const vendorSelect = document.getElementById('vTxnVendorSelect');
        if (vendorSelect && vendorId) {
            vendorSelect.value = vendorId;
        }

        this.updateVendorBalDisplay(vendorId);
        window.openModal('modalVendorTxn');
    }

    updateVendorBalDisplay(vendorId) {
        const infoBox = document.getElementById('vTxnBalInfo');
        const balDisplay = document.getElementById('vTxnCurrentBal');

        if (!vendorId) {
            if (infoBox) infoBox.classList.add('hidden');
            return;
        }

        const stats = this.getVendorStats(vendorId);
        if (balDisplay) balDisplay.textContent = `₹${stats.pendingBalance}`;
        if (infoBox) infoBox.classList.remove('hidden');
    }

    // Handle Vendor Payment / Manual Work Txn
    async handleSaveVendorTxn() {
        if (this.isSaving) return;
        this.isSaving = true;

        const form = document.getElementById('vendorTxnForm');
        const vendorSelect = document.getElementById('vTxnVendorSelect');
        const typeSelect = document.getElementById('vTxnType');
        const bladesInput = document.getElementById('vTxnBlades');
        const rateInput = document.getElementById('vTxnRate');
        const amountPaidInput = document.getElementById('vTxnAmountPaid');
        const notesInput = document.getElementById('vTxnNotes');
        const submitBtn = form ? form.querySelector('button[type="submit"]') : null;

        try {
            const vendorId = vendorSelect ? vendorSelect.value : '';
            const txnType = typeSelect ? typeSelect.value : 'WORK';
            const blades = Number(bladesInput ? bladesInput.value : 0);
            const rate = Number(rateInput ? rateInput.value : 0);
            const amountPaid = Number(amountPaidInput ? amountPaidInput.value : 0);
            const notes = notesInput ? notesInput.value.trim() : '';

            if (!vendorId) {
                window.showToast('Please select a welding partner.', 'warning');
                return;
            }

            const vendor = this.vendors.find(v => v.id === vendorId);
            if (!vendor) {
                window.showToast('Welding partner record not found.', 'error');
                return;
            }

            if (submitBtn) submitBtn.disabled = true;

            const vTxnId = window.apiService.generateVendorTxnId();
            const nowIso = new Date().toISOString();

            let totalCost = 0;
            let finalPaid = 0;

            if (txnType === 'WORK') {
                totalCost = blades * rate;
                finalPaid = amountPaid;
            } else {
                // Standalone Vendor Payment Settlement
                totalCost = 0;
                finalPaid = amountPaid;
            }

            const status = finalPaid >= totalCost && totalCost > 0 ? 'PAID' : (finalPaid > 0 ? 'PARTIAL' : 'PENDING');

            const vTxnRecord = {
                id: vTxnId,
                date: nowIso,
                vendorId: vendorId,
                vendorName: vendor.name,
                bladeQuantity: blades,
                ratePerBlade: rate,
                totalCost: totalCost,
                amountPaid: finalPaid,
                paymentStatus: status,
                notes: notes || (txnType === 'WORK' ? `Outsourced Welding (${blades} blades @ ₹${rate})` : `Payment to Vendor`),
                billId: '',
                syncStatus: 'PENDING_SYNC'
            };

            await window.db.put('vendor_transactions', vTxnRecord);
            await window.db.addToSyncQueue('vendor_transaction', 'CREATE', vTxnRecord);

            if (form) form.reset();
            window.closeModal('modalVendorTxn');
            window.showToast(`Transaction saved for ${vendor.name}!`, 'success');

            await this.loadVendors();
            if (window.dashboardModule) await window.dashboardModule.loadStats();
            if (window.reportsModule) await window.reportsModule.renderActiveReport();
            window.apiService.syncPendingData();
        } catch (err) {
            console.error('[VendorsModule] Error saving vendor transaction:', err);
            window.showToast('Failed to record transaction. Please try again.', 'error');
        } finally {
            this.isSaving = false;
            if (submitBtn) submitBtn.disabled = false;
        }
    }

    // Populate Vendor Dropdowns in Billing Form and Reports Filter
    populateVendorDropdowns() {
        const billVendorSelect = document.getElementById('billWeldingVendorSelect');
        const reportVendorSelect = document.getElementById('reportVendorSelect');
        const txnVendorSelect = document.getElementById('vTxnVendorSelect');

        const activeVendors = this.vendors.filter(v => v.status !== 'INACTIVE');
        const optionsHtml = `<option value="">-- Select Welding Partner --</option>` + 
            activeVendors.map(v => `<option value="${v.id}">${this.escapeHtml(v.name)} (${v.mobile})</option>`).join('');

        if (billVendorSelect) billVendorSelect.innerHTML = optionsHtml;
        if (txnVendorSelect) txnVendorSelect.innerHTML = optionsHtml;
        if (reportVendorSelect) {
            reportVendorSelect.innerHTML = `<option value="">All Welding Partners</option>` + 
                this.vendors.map(v => `<option value="${v.id}">${this.escapeHtml(v.name)}</option>`).join('');
        }
    }

    // Show Vendor Ledger History Modal
    showVendorHistoryModal(vendorId) {
        const vendor = this.vendors.find(v => v.id === vendorId);
        if (!vendor) return;

        const stats = this.getVendorStats(vendorId);
        document.getElementById('vHistoryTitle').textContent = `${vendor.name} - Ledger & Work History`;
        document.getElementById('vHistoryMobile').textContent = `Mobile: ${vendor.mobile}`;
        document.getElementById('vHistoryBalance').textContent = `Pending Payable Balance: ₹${stats.pendingBalance}`;

        const txns = stats.txns.sort((a, b) => new Date(b.date) - new Date(a.date));

        const tbody = document.getElementById('vHistoryTableBody');
        if (!txns || txns.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No transaction history found for this welding partner.</td></tr>`;
        } else {
            tbody.innerHTML = txns.map(t => `
                <tr>
                    <td>${new Date(t.date).toLocaleDateString()}</td>
                    <td><strong>${this.escapeHtml(t.notes || 'Welding Job')}</strong><br><small style="color:var(--text-dim);">${t.id}</small></td>
                    <td>${t.bladeQuantity ? t.bladeQuantity + ' @ ₹' + t.ratePerBlade : '-'}</td>
                    <td class="text-warning">${t.totalCost > 0 ? '₹' + t.totalCost : '-'}</td>
                    <td class="text-success">${t.amountPaid > 0 ? '₹' + t.amountPaid : '-'}</td>
                    <td><span class="badge ${t.paymentStatus === 'PAID' ? 'grinding' : 'welding'}">${t.paymentStatus}</span></td>
                </tr>
            `).join('');
        }

        window.openModal('modalVendorHistory');
    }

    escapeHtml(str) {
        return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
}

window.vendorsModule = new VendorsModule();
