/**
 * Side Panel 管理界面逻辑
 */

class SidePanelManager {
  constructor() {
    this.sites = [];
    this.credentialRules = [];
    this.editingSiteId = null;
    this.editingRuleId = null;
    this.searchKeyword = '';
    this.currentUrl = '';
    this.currentPage = 1;
    this.pageSize = 10;
    this.init();
  }

  async init() {
    await this.updateCurrentUrl();
    await this.loadSites();
    this.setupEventListeners();
    this.setupStorageListener();
    this.checkCurrentPage();
    // 确保手动填充区域始终可见
    this.ensureManualFillVisible();
  }

  /**
   * 设置事件监听
   */
  setupEventListeners() {
    document.getElementById('sitesTabBtn').addEventListener('click', () => {
      this.switchView('sites');
    });

    document.getElementById('settingsTabBtn').addEventListener('click', () => {
      this.switchView('settings');
    });

    // 添加网站按钮
    document.getElementById('addSiteBtn').addEventListener('click', () => {
      this.openModal();
    });

    // 关闭模态框
    document.getElementById('closeModalBtn').addEventListener('click', () => {
      this.closeModal();
    });

    document.getElementById('cancelBtn').addEventListener('click', () => {
      this.closeModal();
    });

    // 表单提交
    document.getElementById('siteForm').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveSite();
    });

    // 手动填充按钮
    document.getElementById('testFillBtn').addEventListener('click', () => {
      this.manualFill();
    });

    // 点击模态框外部关闭
    document.getElementById('siteModal').addEventListener('click', (e) => {
      if (e.target.id === 'siteModal') {
        this.closeModal();
      }
    });

    // 密码显示/隐藏切换按钮
    document.getElementById('passwordToggleBtn').addEventListener('click', () => {
      this.togglePasswordVisibility();
    });

    // 导出配置按钮
    document.getElementById('exportBtn').addEventListener('click', () => {
      this.exportSites();
    });

    // 导入配置按钮
    document.getElementById('importBtn').addEventListener('click', () => {
      document.getElementById('importFileInput').click();
    });

    // 文件选择事件
    document.getElementById('importFileInput').addEventListener('change', (e) => {
      this.handleFileSelect(e);
    });

    // 默认凭证规则按钮
    document.getElementById('rulesBtn').addEventListener('click', () => {
      this.openRulesModal();
    });

    // 关闭规则模态框
    document.getElementById('closeRulesModalBtn').addEventListener('click', () => {
      this.closeRulesModal();
    });

    document.getElementById('rulesModal').addEventListener('click', (e) => {
      if (e.target.id === 'rulesModal') {
        this.closeRulesModal();
      }
    });

    // 添加规则表单提交
    document.getElementById('ruleForm').addEventListener('submit', (e) => {
      e.preventDefault();
      this.addCredentialRule();
    });

    // 搜索输入事件
    document.getElementById('searchInput').addEventListener('input', (e) => {
      this.searchKeyword = e.target.value.trim();
      this.currentPage = 1;
      document.getElementById('searchClearBtn').style.display = e.target.value ? 'flex' : 'none';
      this.renderSites();
    });

    // 搜索清空按钮
    document.getElementById('searchClearBtn').addEventListener('click', () => {
      const input = document.getElementById('searchInput');
      input.value = '';
      this.searchKeyword = '';
      this.currentPage = 1;
      document.getElementById('searchClearBtn').style.display = 'none';
      this.renderSites();
      input.focus();
    });

    // 分页按钮事件
    document.getElementById('prevPageBtn').addEventListener('click', () => {
      if (this.currentPage > 1) {
        this.goToPage(this.currentPage - 1);
      }
    });

    document.getElementById('nextPageBtn').addEventListener('click', () => {
      const filtered = this.getFilteredSites();
      const totalPages = Math.ceil(filtered.length / this.pageSize);
      if (this.currentPage < totalPages) {
        this.goToPage(this.currentPage + 1);
      }
    });

    document.getElementById('jumpPageBtn').addEventListener('click', () => {
      this.jumpToPage();
    });

    document.getElementById('pageJumpInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.jumpToPage();
      }
    });
  }

  switchView(view) {
    const isSitesView = view === 'sites';
    document.getElementById('sitesView').classList.toggle('active', isSitesView);
    document.getElementById('settingsView').classList.toggle('active', !isSitesView);
    document.getElementById('sitesTabBtn').classList.toggle('active', isSitesView);
    document.getElementById('settingsTabBtn').classList.toggle('active', !isSitesView);
    document.getElementById('sitesTabBtn').setAttribute('aria-selected', String(isSitesView));
    document.getElementById('settingsTabBtn').setAttribute('aria-selected', String(!isSitesView));
    document.getElementById('viewTitle').textContent = isSitesView ? '网站管理' : '配置';
    document.getElementById('addSiteBtn').style.display = isSitesView ? '' : 'none';
  }

  /**
   * 设置存储监听器
   */
  setupStorageListener() {
    // 监听 storage 变化，自动刷新列表
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes.sites) {
        // 当 sites 数据发生变化时，重新加载列表
        this.loadSites();
      }
    });
  }

  /**
   * 加载网站列表
   */
  async loadSites() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getSites' });
      if (response && response.success) {
        this.sites = response.sites || [];
        this.renderSites();
        console.log('网站列表已刷新，共', this.sites.length, '个网站');
      } else {
        console.error('加载网站列表失败:', response?.error || '未知错误');
        // 即使失败也尝试渲染空列表
        this.sites = [];
        this.renderSites();
      }
    } catch (error) {
      console.error('加载网站列表异常:', error);
      // 发生异常时也尝试渲染空列表
      this.sites = [];
      this.renderSites();
    }
  }

  async updateCurrentUrl() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentUrl = tab?.url || '';
    } catch (error) {
      this.currentUrl = '';
    }
  }

  matchesCurrentUrl(site) {
    if (!this.currentUrl || !site.urlPattern) return false;

    try {
      const patternUrl = new URL(site.urlPattern);
      if (patternUrl.origin !== new URL(this.currentUrl).origin) return false;
    } catch (error) {
      // 含通配符的模式继续按正则匹配
    }

    const regexPattern = site.urlPattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');

    try {
      return new RegExp('^' + regexPattern, 'i').test(this.currentUrl);
    } catch (error) {
      return false;
    }
  }

  getCurrentSite() {
    return this.sites
      .filter(site => this.matchesCurrentUrl(site))
      .sort((a, b) => (b.pinnedAt || 0) - (a.pinnedAt || 0))[0] || null;
  }

  /**
   * 获取过滤后的网站列表（当前页面匹配项优先，其余按 pinnedAt 降序）
   */
  getFilteredSites() {
    let list = this.sites;
    if (this.searchKeyword) {
      const keyword = this.searchKeyword.toLowerCase();
      list = list.filter(site =>
        site.name.toLowerCase().includes(keyword) ||
        site.urlPattern.toLowerCase().includes(keyword)
      );
    }
    return [...list].sort((a, b) => {
      const matchDiff = Number(this.matchesCurrentUrl(b)) - Number(this.matchesCurrentUrl(a));
      return matchDiff || (b.pinnedAt || 0) - (a.pinnedAt || 0);
    });
  }

  renderSites(scrollToBottom = false) {
    const sitesList = document.getElementById('sitesList');
    const emptyState = document.getElementById('emptyState');

    if (!sitesList) {
      console.error('sitesList 元素不存在');
      return;
    }

    const filtered = this.getFilteredSites();
    document.getElementById('siteCount').textContent = this.searchKeyword
      ? `${filtered.length} 条结果`
      : `${this.sites.length} 条配置`;

    if (filtered.length === 0) {
      if (emptyState) {
        emptyState.style.display = 'block';
        emptyState.querySelector('p').textContent = this.searchKeyword ? '没有匹配的网站' : '还没有添加任何网站';
      }
      sitesList.innerHTML = '';
      if (emptyState) {
        sitesList.appendChild(emptyState);
      }
      this.renderPagination(0);
      return;
    }

    if (emptyState) {
      emptyState.style.display = 'none';
    }

    // 分页计算
    const totalPages = Math.ceil(filtered.length / this.pageSize);
    if (this.currentPage > totalPages) {
      this.currentPage = totalPages;
    }
    const startIndex = (this.currentPage - 1) * this.pageSize;
    const pageItems = filtered.slice(startIndex, startIndex + this.pageSize);

    sitesList.innerHTML = '';
    const currentSiteId = this.getCurrentSite()?.id;
    pageItems.forEach(site => {
      const siteItem = this.createSiteItem(site, site.id === currentSiteId);
      sitesList.appendChild(siteItem);
    });

    this.renderPagination(filtered.length);

    if (scrollToBottom) {
      setTimeout(() => {
        const sitesView = document.getElementById('sitesView');
        sitesView.scrollTop = sitesView.scrollHeight;
      }, 0);
    }
  }

  goToPage(page) {
    this.currentPage = page;
    this.renderSites();

    const sitesView = document.getElementById('sitesView');
    const searchBar = document.querySelector('.search-bar');
    const listHeading = document.querySelector('.list-heading');
    const listTop = listHeading.getBoundingClientRect().top
      - sitesView.getBoundingClientRect().top
      + sitesView.scrollTop
      - searchBar.offsetHeight;
    sitesView.scrollTop = Math.max(0, listTop);
  }

  jumpToPage() {
    const input = document.getElementById('pageJumpInput');
    const totalPages = Math.ceil(this.getFilteredSites().length / this.pageSize);
    const requestedPage = Math.trunc(Number(input.value)) || 1;
    this.goToPage(Math.min(Math.max(requestedPage, 1), totalPages));
  }

  /**
   * 渲染分页控件
   */
  renderPagination(totalItems) {
    const pagination = document.getElementById('pagination');
    const prevBtn = document.getElementById('prevPageBtn');
    const nextBtn = document.getElementById('nextPageBtn');
    const pageInfo = document.getElementById('pageInfo');

    const totalPages = Math.ceil(totalItems / this.pageSize);

    if (totalPages <= 1) {
      pagination.style.display = 'none';
      return;
    }

    pagination.style.display = 'flex';
    pageInfo.textContent = `${this.currentPage} / ${totalPages}`;
    const pageJumpInput = document.getElementById('pageJumpInput');
    pageJumpInput.max = totalPages;
    prevBtn.disabled = this.currentPage <= 1;
    nextBtn.disabled = this.currentPage >= totalPages;
  }

  /**
   * 创建网站项
   */
  createSiteItem(site, isCurrent) {
    const item = document.createElement('div');
    const isPinned = !!site.pinnedAt;
    item.className = 'site-item' + (isPinned ? ' pinned' : '') + (isCurrent ? ' current-site' : '');
    item.dataset.siteId = site.id;
    if (isCurrent) item.setAttribute('aria-current', 'true');
    item.innerHTML = `
      <div class="site-info">
        <div class="site-title">
          <h3>${this.escapeHtml(site.name)}</h3>
          ${isCurrent ? '<span class="badge badge-current">当前生效</span>' : ''}
        </div>
        <p class="site-url">${this.escapeHtml(site.urlPattern)}</p>
        <div class="site-options">
          <span class="badge ${site.autoFill ? 'badge-success' : 'badge-disabled'}">
            ${site.autoFill ? '自动填充' : '手动填充'}
          </span>
          ${site.autoLogin ? '<span class="badge badge-info">自动登录</span>' : ''}
          ${isPinned ? '<span class="badge badge-info">已置顶</span>' : ''}
        </div>
      </div>
      <div class="site-actions">
        <button class="btn-icon btn-duplicate" data-action="duplicate" data-id="${site.id}" data-tooltip="复制配置" aria-label="复制配置">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/></svg>
        </button>
        <button class="btn-icon ${isPinned ? 'pinned-active' : ''}" data-action="pin" data-id="${site.id}" data-tooltip="${isPinned ? '取消置顶' : '置顶'}" aria-label="${isPinned ? '取消置顶' : '置顶'}" aria-pressed="${isPinned}">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="pin-head" d="M9 10.8V5L7 3h10l-2 2v5.8a2 2 0 0 0 .4 1.2L17 14H7l1.6-2a2 2 0 0 0 .4-1.2Z"/><path class="pin-stem" d="M12 14v7"/></svg>
        </button>
        <button class="btn-icon" data-action="open" data-id="${site.id}" data-tooltip="打开登录页面" aria-label="打开登录页面">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.1-1.1"/></svg>
        </button>
        <button class="btn-icon" data-action="edit" data-id="${site.id}" data-tooltip="编辑" aria-label="编辑">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
        </button>
        <button class="btn-icon" data-action="delete" data-id="${site.id}" data-tooltip="删除" aria-label="删除">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>
        </button>
      </div>
    `;
    item.querySelector('.site-url').title = site.urlPattern;

    // 绑定事件
    item.querySelector('[data-action="duplicate"]').addEventListener('click', (event) => {
      this.duplicateSite(site.id, event.currentTarget);
    });

    item.querySelector('[data-action="pin"]').addEventListener('click', () => {
      this.togglePin(site.id);
    });

    item.querySelector('[data-action="open"]').addEventListener('click', () => {
      this.openLoginUrl(site);
    });

    item.querySelector('[data-action="edit"]').addEventListener('click', () => {
      this.editSite(site.id);
    });

    item.querySelector('[data-action="delete"]').addEventListener('click', () => {
      this.deleteSite(site.id);
    });

    return item;
  }

  /**
   * 打开模态框
   */
  openModal(site = null) {
    const modal = document.getElementById('siteModal');
    const form = document.getElementById('siteForm');
    const modalTitle = document.getElementById('modalTitle');

    if (!modal || !form || !modalTitle) {
      // 元素不存在，静默处理
      alert('无法打开表单，请刷新页面后重试');
      return;
    }

    if (site) {
      // 编辑模式
      this.editingSiteId = site.id;
      modalTitle.textContent = '编辑网站';
      document.getElementById('siteName').value = site.name;
      document.getElementById('urlPattern').value = site.urlPattern;
      document.getElementById('loginUrl').value = site.loginUrl || '';
      // 回显解密后的账号和密码
      document.getElementById('username').value = site.username || '';
      const passwordInput = document.getElementById('password');
      passwordInput.value = site.password || '';
      // 编辑模式下默认显示密码（明文）
      passwordInput.type = 'text';
      document.querySelector('.password-toggle-icon').textContent = '🙈';  // 眼睛闭合图标，表示当前是显示状态
      document.getElementById('autoFill').checked = site.autoFill;
      document.getElementById('autoLogin').checked = site.autoLogin;
    } else {
      // 添加模式
      this.editingSiteId = null;
      modalTitle.textContent = '添加网站';
      form.reset();
      // 添加模式下密码输入框默认明文显示，与编辑模式一致
      const passwordInput = document.getElementById('password');
      passwordInput.type = 'text';
      document.querySelector('.password-toggle-icon').textContent = '🙈';  // 眼睛闭合图标，表示当前是显示状态
      document.getElementById('autoFill').checked = true;
      document.getElementById('autoLogin').checked = true;
    }

    if (modal) {
      modal.style.display = 'flex';
    }

    if (!site) {
      this.prefillCurrentTabUrl();
    }
  }

  /**
   * 使用当前激活网页地址预填新增表单
   */
  async prefillCurrentTabUrl() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentUrl = tab?.url || '';

      // 仅预填普通网页，忽略 chrome://、edge://、扩展页等内部页面
      if (!/^https?:\/\//i.test(currentUrl) || this.editingSiteId !== null) {
        return;
      }

      const urlPatternInput = document.getElementById('urlPattern');
      const loginUrlInput = document.getElementById('loginUrl');

      // 查询期间若用户已经开始输入，则保留用户内容
      if (urlPatternInput && !urlPatternInput.value) {
        urlPatternInput.value = currentUrl;
      }
      if (loginUrlInput && !loginUrlInput.value) {
        loginUrlInput.value = currentUrl;
      }

      // 按默认凭证规则预填用户名和密码
      await this.prefillDefaultCredentials(currentUrl);
    } catch (error) {
      console.error('获取当前网页地址失败:', error);
    }
  }

  /**
   * 根据 URL 命中默认凭证规则时，预填用户名和密码
   */
  async prefillDefaultCredentials(url) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'matchCredentialRule',
        url
      });
      if (response && response.success && response.matched) {
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        // 不覆盖用户已输入的内容
        if (usernameInput && !usernameInput.value) {
          usernameInput.value = response.username;
        }
        if (passwordInput && !passwordInput.value) {
          passwordInput.value = response.password;
        }
      }
    } catch (error) {
      console.error('匹配默认凭证规则失败:', error);
    }
  }

  /**
   * 打开默认凭证规则模态框
   */
  async openRulesModal() {
    const modal = document.getElementById('rulesModal');
    if (!modal) return;
    await this.loadCredentialRules();
    modal.style.display = 'flex';
  }

  /**
   * 关闭默认凭证规则模态框
   */
  closeRulesModal() {
    document.getElementById('rulesModal').style.display = 'none';
    document.getElementById('ruleForm').reset();
    this.resetRuleFormMode();
  }

  /**
   * 恢复规则表单为添加模式
   */
  resetRuleFormMode() {
    this.editingRuleId = null;
    document.getElementById('ruleSubmitBtn').textContent = '添加规则';
  }

  /**
   * 加载默认凭证规则
   */
  async loadCredentialRules() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getCredentialRules' });
      if (response && response.success) {
        this.credentialRules = response.rules || [];
      } else {
        this.credentialRules = [];
      }
    } catch (error) {
      console.error('加载默认凭证规则失败:', error);
      this.credentialRules = [];
    }
    this.renderCredentialRules();
  }

  /**
   * 渲染规则列表
   */
  renderCredentialRules() {
    const rulesList = document.getElementById('rulesList');
    if (!rulesList) return;

    if (this.credentialRules.length === 0) {
      rulesList.innerHTML = '<p class="rules-empty">暂无规则，请在下方添加</p>';
      return;
    }

    rulesList.innerHTML = '';
    this.credentialRules.forEach(rule => {
      const item = document.createElement('div');
      item.className = 'rule-item';
      item.innerHTML = `
        <div class="rule-info">
          <div class="rule-pattern">${this.escapeHtml(rule.urlPattern)}</div>
          <div class="rule-credentials">${this.escapeHtml(rule.username)} / ${this.escapeHtml(rule.password)}</div>
        </div>
        <button type="button" class="rule-edit" title="编辑规则">✏️</button>
        <button type="button" class="rule-delete" title="删除规则">🗑️</button>
      `;
      item.querySelector('.rule-edit').addEventListener('click', () => {
        this.editCredentialRule(rule.id);
      });
      item.querySelector('.rule-delete').addEventListener('click', () => {
        this.deleteCredentialRule(rule.id);
      });
      rulesList.appendChild(item);
    });
  }

  /**
   * 编辑规则：回填到表单，切换为编辑模式
   */
  editCredentialRule(ruleId) {
    const rule = this.credentialRules.find(r => r.id === ruleId);
    if (!rule) return;

    this.editingRuleId = ruleId;
    document.getElementById('ruleUrlPattern').value = rule.urlPattern;
    document.getElementById('ruleUsername').value = rule.username;
    document.getElementById('rulePassword').value = rule.password;
    document.getElementById('ruleSubmitBtn').textContent = '保存修改';
    document.getElementById('ruleUrlPattern').focus();
  }

  /**
   * 提交规则表单（添加或保存编辑）
   */
  async addCredentialRule() {
    const urlPattern = document.getElementById('ruleUrlPattern').value.trim();
    const username = document.getElementById('ruleUsername').value.trim();
    const password = document.getElementById('rulePassword').value;

    if (!urlPattern || !username || !password) {
      alert('请填写完整的规则信息');
      return;
    }

    if (this.editingRuleId) {
      const index = this.credentialRules.findIndex(r => r.id === this.editingRuleId);
      if (index !== -1) {
        this.credentialRules[index] = { id: this.editingRuleId, urlPattern, username, password };
      }
    } else {
      this.credentialRules.push({ urlPattern, username, password });
    }
    await this.persistCredentialRules();
    document.getElementById('ruleForm').reset();
    this.resetRuleFormMode();
  }

  /**
   * 删除规则
   */
  async deleteCredentialRule(ruleId) {
    if (!confirm('确定要删除这条规则吗？')) {
      return;
    }
    this.credentialRules = this.credentialRules.filter(rule => rule.id !== ruleId);
    if (this.editingRuleId === ruleId) {
      document.getElementById('ruleForm').reset();
      this.resetRuleFormMode();
    }
    await this.persistCredentialRules();
  }

  /**
   * 将当前规则列表保存到后台
   */
  async persistCredentialRules() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'saveCredentialRules',
        rules: this.credentialRules
      });
      if (response && response.success) {
        await this.loadCredentialRules();
      } else {
        alert('保存规则失败: ' + (response?.error || '未知错误'));
      }
    } catch (error) {
      alert('保存规则失败: ' + error.message);
    }
  }

  /**
   * 关闭模态框
   */
  closeModal() {
    document.getElementById('siteModal').style.display = 'none';
    document.getElementById('siteForm').reset();
    this.editingSiteId = null;
  }

  /**
   * 切换密码显示/隐藏
   */
  togglePasswordVisibility() {
    const passwordInput = document.getElementById('password');
    const toggleIcon = document.querySelector('.password-toggle-icon');
    
    if (passwordInput.type === 'password') {
      passwordInput.type = 'text';
      toggleIcon.textContent = '🙈';  // 眼睛闭合图标，表示当前是显示状态
    } else {
      passwordInput.type = 'password';
      toggleIcon.textContent = '👁️';  // 眼睛睁开图标，表示当前是隐藏状态
    }
  }

  /**
   * 保存网站
   */
  async saveSite() {
    const name = document.getElementById('siteName').value.trim();
    const urlPattern = document.getElementById('urlPattern').value.trim();
    const loginUrl = document.getElementById('loginUrl').value.trim();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const autoFill = document.getElementById('autoFill').checked;
    const autoLogin = document.getElementById('autoLogin').checked;

    if (!name || !urlPattern || !username || !password) {
      alert('请填写所有必填项');
      return;
    }

    try {
      const siteData = {
        name,
        urlPattern,
        loginUrl,
        username,
        password,
        autoFill,
        autoLogin
      };

      if (this.editingSiteId) {
        siteData.id = this.editingSiteId;
        const response = await chrome.runtime.sendMessage({
          action: 'updateSite',
          site: siteData
        });
        if (response && response.success) {
          // 直接更新本地列表中的网站
          const index = this.sites.findIndex(s => s.id === this.editingSiteId);
          if (index !== -1 && response.site) {
            this.sites[index] = response.site;
            this.renderSites();
          } else {
            // 如果找不到，重新加载列表
            await this.loadSites();
          }
          this.closeModal();
        } else {
          alert('更新失败: ' + (response?.error || '未知错误'));
        }
      } else {
        const response = await chrome.runtime.sendMessage({
          action: 'saveSite',
          site: siteData
        });
        if (response && response.success) {
          // 直接添加新网站到本地列表
          if (response.site) {
            this.sites.push(response.site);
            // 添加成功后，滚动到底部显示最新添加的元素
            this.renderSites(true);
          } else {
            // 如果响应中没有网站数据，重新加载列表
            await this.loadSites();
            // 加载完成后也滚动到底部
            const sitesView = document.getElementById('sitesView');
            if (sitesView) {
              setTimeout(() => {
                sitesView.scrollTop = sitesView.scrollHeight;
              }, 100);
            }
          }
          this.closeModal();
        } else {
          alert('保存失败: ' + (response?.error || '未知错误'));
        }
      }
    } catch (error) {
      alert('保存失败: ' + (error.message || '未知错误'));
    }
  }

  /**
   * 编辑网站
   */
  async editSite(siteId) {
    const site = this.sites.find(s => s.id === siteId);
    if (site) {
      // 获取解密后的用户名和密码
      try {
        const response = await chrome.runtime.sendMessage({
          action: 'getDecryptedCredentials',
          siteId: siteId
        });
        if (response && response.success) {
          site.username = response.username;
          site.password = response.password;
        }
      } catch (error) {
        console.error('获取凭证失败:', error);
      }
      this.openModal(site);
    }
  }

  /**
   * 复制网站配置
   */
  async duplicateSite(siteId, button) {
    if (!button || button.disabled) {
      return;
    }

    const originalContent = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-loading');
    button.innerHTML = '<span aria-hidden="true">…</span>';
    button.setAttribute('aria-label', '正在复制配置');

    try {
      let response = await chrome.runtime.sendMessage({
        action: 'duplicateSite',
        siteId
      });

      // 兼容尚未刷新到 duplicateSite 消息处理器的后台 Service Worker
      if (!response) {
        response = await this.duplicateSiteWithExistingActions(siteId);
        response.usedFallback = true;
      }

      if (!response.success || !response.site) {
        throw new Error(response.error || '后台未返回复制结果，请重新加载扩展后重试');
      }

      // 重新读取后台列表，避免与 storage 变化监听产生重复插入
      await this.loadSites();

      this.searchKeyword = '';
      const searchInput = document.getElementById('searchInput');
      const searchClearBtn = document.getElementById('searchClearBtn');
      if (searchInput) searchInput.value = '';
      if (searchClearBtn) searchClearBtn.style.display = 'none';

      const duplicateIndex = this.getFilteredSites().findIndex(site => site.id === response.site.id);
      this.currentPage = Math.max(1, Math.floor(duplicateIndex / this.pageSize) + 1);
      this.renderSites();

      requestAnimationFrame(() => {
        const duplicatedItem = document.querySelector(`[data-site-id="${response.site.id}"]`);
        if (duplicatedItem) {
          duplicatedItem.classList.add('just-duplicated');
          duplicatedItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    } catch (error) {
      button.innerHTML = originalContent;
      button.disabled = false;
      button.classList.remove('is-loading');
      button.setAttribute('aria-label', '复制当前配置');
      alert('复制失败: ' + error.message);
    }
  }

  /**
   * 使用现有消息接口兼容复制配置
   */
  async duplicateSiteWithExistingActions(siteId) {
    const sourceSite = this.sites.find(site => site.id === siteId);
    if (!sourceSite) {
      return { success: false, error: '找不到要复制的网站配置' };
    }

    const credentials = await chrome.runtime.sendMessage({
      action: 'getDecryptedCredentials',
      siteId
    });

    if (!credentials || !credentials.success) {
      return { success: false, error: credentials?.error || '无法读取网站凭证' };
    }

    return await chrome.runtime.sendMessage({
      action: 'saveSite',
      site: {
        name: `${sourceSite.name} - 副本`,
        urlPattern: sourceSite.urlPattern,
        loginUrl: sourceSite.loginUrl || '',
        username: credentials.username,
        password: credentials.password,
        autoFill: sourceSite.autoFill,
        autoLogin: sourceSite.autoLogin,
        pinnedAt: sourceSite.pinnedAt || 0
      }
    });
  }

  /**
   * 删除网站
   */
  async deleteSite(siteId) {
    if (!confirm('确定要删除这个网站配置吗？')) {
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        action: 'deleteSite',
        siteId: siteId
      });
      if (response && response.success) {
        await this.loadSites();
      } else {
        alert('删除失败: ' + (response?.error || '未知错误'));
      }
    } catch (error) {
      // 静默处理错误
      alert('删除失败: ' + error.message);
    }
  }

  /**
   * 检查当前页面
   */
  async checkCurrentPage() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;

      // 向 content script 发送消息检查页面
      chrome.tabs.sendMessage(tab.id, { action: 'checkPage' }, (response) => {
        if (chrome.runtime.lastError) {
          // content script 可能未加载，但仍然显示手动填充按钮
          this.showManualFillWithError('页面未加载或需要刷新');
          return;
        }

        if (response && response.result) {
          const info = document.getElementById('currentPageInfo');
          const currentUrl = document.getElementById('currentUrl');
          const detectionStatus = document.getElementById('detectionStatus');

          // 检查元素是否存在
          if (!info || !currentUrl || !detectionStatus) {
            // 元素不存在，静默处理
            return;
          }

          currentUrl.textContent = response.result.url;
          
          if (response.result.hasLoginForm) {
            if (response.result.matchedSite) {
              detectionStatus.textContent = `✓ 已匹配: ${response.result.matchedSite.name}`;
              detectionStatus.className = 'value status-success';
            } else {
              detectionStatus.textContent = '✓ 检测到登录表单（未匹配）';
              detectionStatus.className = 'value status-warning';
            }
          } else {
            detectionStatus.textContent = '✗ 未检测到登录表单';
            detectionStatus.className = 'value status-error';
          }

          info.style.display = 'block';
        } else {
          this.showManualFillWithError('无法检测页面状态');
        }
      });
    } catch (error) {
      // 静默处理错误
      this.showManualFillWithError('检查页面时出错');
    }
  }

  /**
   * 显示手动填充区域（带错误信息）
   */
  showManualFillWithError(message) {
    const info = document.getElementById('currentPageInfo');
    const currentUrl = document.getElementById('currentUrl');
    const detectionStatus = document.getElementById('detectionStatus');

    // 检查元素是否存在
    if (!info || !currentUrl || !detectionStatus) {
      // 元素不存在，静默处理
      return;
    }

    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs[0] && currentUrl) {
          currentUrl.textContent = tabs[0].url || '未知页面';
        } else if (currentUrl) {
          currentUrl.textContent = '无法获取页面URL';
        }
      });
    } catch (e) {
      if (currentUrl) {
        currentUrl.textContent = '未知页面';
      }
    }

    if (detectionStatus) {
      detectionStatus.textContent = message || '⚠ 无法检测页面';
      detectionStatus.className = 'value status-warning';
    }
    
    if (info) {
      info.style.display = 'block';
    }
  }

  /**
   * 确保手动填充区域可见
   */
  ensureManualFillVisible() {
    // 如果检查页面失败，至少显示手动填充按钮
    // 使用 requestAnimationFrame 确保 DOM 已准备好
    requestAnimationFrame(() => {
      setTimeout(() => {
        // 检查模态框是否打开，如果打开则不执行
        const modal = document.getElementById('siteModal');
        if (modal && modal.style.display === 'flex') {
          return; // 模态框打开时，不执行此操作
        }
        
        const info = document.getElementById('currentPageInfo');
        if (info) {
          // 检查元素是否真的隐藏（包括内联样式和计算样式）
          const computedStyle = window.getComputedStyle(info);
          if (computedStyle.display === 'none' || info.style.display === 'none') {
            this.showManualFillWithError('点击手动填充按钮进行填充');
          }
        } else {
          // 如果元素不存在，静默处理，不显示警告
          // 元素不存在，静默处理
        }
      }, 500);
    });
  }

  /**
   * 手动填充
   */
  async manualFill() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;

      chrome.tabs.sendMessage(tab.id, { action: 'manualFill' }, (response) => {
        if (chrome.runtime.lastError) {
          alert('无法连接到页面，请刷新页面后重试');
          return;
        }
        if (response && response.success) {
          alert('填充成功！');
          // 侧边栏不需要关闭窗口
        }
      });
    } catch (error) {
      // 静默处理错误
      alert('填充失败: ' + error.message);
    }
  }

  /**
   * 切换置顶状态
   */
  async togglePin(siteId) {
    const site = this.sites.find(s => s.id === siteId);
    if (!site) return;

    const newPinnedAt = site.pinnedAt ? 0 : Date.now();

    try {
      const response = await chrome.runtime.sendMessage({
        action: 'updateSite',
        site: { id: siteId, pinnedAt: newPinnedAt }
      });
      if (response && response.success) {
        const index = this.sites.findIndex(s => s.id === siteId);
        if (index !== -1 && response.site) {
          this.sites[index] = response.site;
          this.renderSites();
        } else {
          await this.loadSites();
        }
      } else {
        alert('置顶操作失败: ' + (response?.error || '未知错误'));
      }
    } catch (error) {
      alert('置顶操作失败: ' + error.message);
    }
  }

  /**
   * 打开登录页面链接
   */
  openLoginUrl(site) {
    let url = site.loginUrl;
    if (!url) {
      // fallback: 使用 urlPattern 去掉末尾通配符
      url = site.urlPattern.replace(/[*?]+$/, '');
    }
    if (url) {
      chrome.tabs.create({ url });
    }
  }

  /**
   * HTML 转义
   */
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * 导出网站配置
   */
  async exportSites() {
    try {
      // 使用 downloads API，在 background script 中处理下载，避免 popup 关闭导致的问题
      const response = await new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('导出超时，请重试'));
        }, 10000);
        
        chrome.runtime.sendMessage({ action: 'exportSites' }, (response) => {
          clearTimeout(timeoutId);
          
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          
          resolve(response);
        });
      });
      
      if (!response) {
        alert('导出失败: 未收到响应');
        return;
      }
      
      if (response.success) {
        alert(`成功导出 ${response.count} 个网站配置\n文件已保存为: ${response.filename}`);
      } else {
        const errorMsg = response?.error || '未知错误';
        console.error('导出失败:', errorMsg);
        alert('导出失败: ' + errorMsg);
      }
    } catch (error) {
      console.error('导出配置失败:', error);
      alert('导出失败: ' + error.message);
    }
  }

  /**
   * 处理文件选择
   */
  async handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) {
      return;
    }

    // 重置文件输入
    event.target.value = '';

    try {
      const text = await file.text();
      const importData = JSON.parse(text);
      
      // 验证数据格式
      if (!importData.sites || !Array.isArray(importData.sites)) {
        alert('导入失败: 文件格式错误，缺少 sites 数组');
        return;
      }

      if (importData.sites.length === 0) {
        alert('导入失败: 文件中没有网站配置');
        return;
      }

      // 确认导入
      const confirmMsg = `确定要导入 ${importData.sites.length} 个网站配置吗？\n导入的配置将添加到现有配置中。`;
      if (!confirm(confirmMsg)) {
        return;
      }

      // 调用导入接口
      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          action: 'importSites',
          sites: importData.sites
        }, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(response);
        });
      });

      if (!response) {
        alert('导入失败: 未收到响应');
        return;
      }

      if (response.success) {
        let message = '';
        if (response.message) {
          // 如果所有配置都已存在
          message = response.message;
        } else {
          // 有新的配置导入
          message = `成功导入 ${response.importedCount} 个网站配置`;
          if (response.skippedCount > 0) {
            message += `\n已跳过 ${response.skippedCount} 个重复配置`;
          }
          message += `\n当前共有 ${response.totalCount} 个网站配置`;
        }
        alert(message);
        // 刷新列表
        await this.loadSites();
      } else {
        const errorMsg = response?.error || '未知错误';
        console.error('导入失败:', errorMsg);
        alert('导入失败: ' + errorMsg);
      }
    } catch (error) {
      console.error('导入配置失败:', error);
      if (error instanceof SyntaxError) {
        alert('导入失败: JSON 格式错误');
      } else {
        alert('导入失败: ' + error.message);
      }
    }
  }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  new SidePanelManager();
});

