import { Component, ViewChild, ElementRef, AfterViewInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { AppService } from 'src/app/app.service';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import * as moment from 'moment';
const _window: any = window;
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

import { MatSort } from '@angular/material/sort';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { Location } from '@angular/common';

declare global {
  interface Window {
    Android: {
      receiveJson: (json: string) => void;
    };
  }
}

@Component({
  selector: 'app-dispen',
  templateUrl: './dispen.component.html',
  styleUrls: ['./dispen.component.css'],
})
export class DispenComponent implements AfterViewInit, OnDestroy {
  assets: any = null;
  isLoading: boolean = false;

  // ============================================
  // CUTE CARTOON DISPENSING MODAL STATE
  // ============================================
  isDispensing: boolean = false;
  dispenseStepIndex: number = 0;
  dispenseProgressPercent: number = 0;
  dispenseInterval: any = null;
  dispenseSteps: Array<{ icon: string; title: string; subtitle: string }> = [
    {
      icon: '🛗',
      title: 'ลิฟต์กำลังเคลื่อนที่ไปยังพิกัดช่องเก็บยา...',
      subtitle: 'เข้าสู่พิกัดจัดเก็บยาอัตโนมัติความเร็วสูง'
    },
    {
      icon: '📦',
      title: 'กลไกกำลังนำส่งยาลงสู่ตะกร้าลำเลียง...',
      subtitle: 'ตรวจนับจำนวนยาและส่งต่อเข้าสู่ระบบขนส่งภายในตู้'
    },
    {
      icon: '🏎️',
      title: 'ลิฟต์ความเร็วสูงกำลังนำส่งยาลงสู่ช่องจ่ายยา...',
      subtitle: 'ระบบ High-Speed Cycle ประตูฉนวนเปิดพร้อมรับยา'
    },
    {
      icon: '🚪',
      title: 'ประตูจ่ายยาเปิดออกแล้ว กรุณารับยาที่ช่องรับยาด้านล่าง 👇',
      subtitle: 'หยิบยาออกจากช่องรับ ระบบตรวจจับเซนเซอร์และปิดประตูอัตโนมัติ'
    }
  ];

  get currentDispenseStep(): { icon: string; title: string; subtitle: string } {
    return this.dispenseSteps[this.dispenseStepIndex] || this.dispenseSteps[0];
  }

  startDispensingAnimation(item?: any): void {
    this.isDispensing = true;
    this.dispenseStepIndex = 0;
    this.dispenseProgressPercent = 8;

    if (this.dispenseInterval) {
      clearInterval(this.dispenseInterval);
    }

    const startTime = Date.now();
    const targetDurationMs = 7000;

    this.dispenseInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(95, Math.floor((elapsed / targetDurationMs) * 95));
      this.dispenseProgressPercent = Math.max(this.dispenseProgressPercent, progress);

      if (this.dispenseProgressPercent < 25) {
        this.dispenseStepIndex = 0;
      } else if (this.dispenseProgressPercent < 55) {
        this.dispenseStepIndex = 1;
      } else if (this.dispenseProgressPercent < 85) {
        this.dispenseStepIndex = 2;
      } else {
        this.dispenseStepIndex = 3;
      }
      this.cdr.detectChanges();
    }, 250);
  }

  stopDispensingAnimation(isSuccess: boolean = true): void {
    if (this.dispenseInterval) {
      clearInterval(this.dispenseInterval);
      this.dispenseInterval = null;
    }
    if (isSuccess) {
      this.dispenseProgressPercent = 100;
      this.dispenseStepIndex = 3;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.isDispensing = false;
        this.isLoading = false;
        this.cdr.detectChanges();
      }, 1200);
    } else {
      this.isDispensing = false;
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }
  isRefreshing: boolean = false;
  userInfo: any = null;
  selectedDate: string = moment(new Date()).format('YYYY-MM-DD');
  selectedDateObj: Date = new Date();
  showCalendar: boolean = false;
  activeTab: string = 'wait';

  get isToday(): boolean {
    return this.selectedDate === moment().format('YYYY-MM-DD');
  }

  detailOrder: any[] = [];
  selectOrder: any = null;
  selectItem: any = null;

  listWait: Array<any> = [];
  dataWait: any;
  @ViewChild('sortWait') sortWait!: MatSort;
  @ViewChild('paginWait') paginWait!: MatPaginator;
  displayHis: string[] = [
    'WardName',
    'PrescriptionNo',
    'Hn',
    'An',
    'PatientName',
  ];

  listDone: Array<any> = [];
  dataDone: any;
  @ViewChild('sortDone') sortDone!: MatSort;
  @ViewChild('paginDone') paginDone!: MatPaginator;
  displayDone: string[] = [
    'WardName',
    'PrescriptionNo',
    'Hn',
    'An',
    'PatientName',
  ];

  listDetail: Array<any> = [];
  dataDetail: any;
  @ViewChild('sortDetail') sortDetail!: MatSort;
  @ViewChild('paginDetail') paginDetail!: MatPaginator;
  displayDetail: string[] = [
    'BinIDs',
    'DrugName',
    'In_Qty',
    'Total_Qty',
    'DispensedDose',
    'DispensedUnit',
    'status',
    'option',
  ];

  campaign = new FormGroup({
    picker: new FormControl(new Date()),
  });

  wardList: any[] = [];
  selectedWard: string = 'W';
  isLevel0: boolean = false;
  userWardDesc: string = '';
  showWardDropdown: boolean = false;
  wardSearchQuery: string = '';

  get filteredWardList(): any[] {
    if (!this.wardSearchQuery || !this.wardSearchQuery.trim()) {
      return this.wardList;
    }
    const q = this.wardSearchQuery.trim().toLowerCase();
    return this.wardList.filter(
      (w) =>
        (w.wardcode && String(w.wardcode).toLowerCase().includes(q)) ||
        (w.warddesc && String(w.warddesc).toLowerCase().includes(q))
    );
  }

  getSelectedWardName(): string {
    if (!this.selectedWard || this.selectedWard === 'W' || this.selectedWard === 'ALL') {
      return 'ทุกหอผู้ป่วย (All Wards)';
    }
    const found = this.wardList.find((w) => w.wardcode === this.selectedWard);
    return found ? `${found.wardcode} - ${found.warddesc}` : this.selectedWard;
  }

  private isNavigatingHome: boolean = false;

  get isOrderScan(): boolean {
    return (
      this.userInfo?.isKiosk === true ||
      sessionStorage.getItem('isOrderScan') === 'true'
    );
  }

  constructor(
    private service: AppService,
    private http: HttpClient,
    private router: Router,
    private location: Location,
    private cdr: ChangeDetectorRef
  ) {
    this.assets = this.service.assets;
  }

  ngAfterViewInit(): void {
    this.isNavigatingHome = false;
    this.userInfo = JSON.parse(sessionStorage.getItem('userInfo') || '{}');
    console.log(this.userInfo);
    if (this.userInfo && this.userInfo.UserId) {
      const userLevel = this.userInfo?.Level ?? this.userInfo?.level;
      this.isLevel0 = (userLevel === 0 || userLevel === '0');
      this.userWardDesc = this.userInfo?.warddesc || this.userInfo?.wardcode || 'หอผู้ป่วย';

      if (!this.isLevel0) {
        this.fetchWards();
      }

      const data = {
        action: 'standby_lift',
        PrescriptionNo: null,
        SeqNo: null,
        check: 2,
        userPrint: null,
      };

      if (window.Android && window.Android.receiveJson) {
        const json = JSON.stringify(data);
        window.Android.receiveJson(json);
      } else {
        console.warn('Android interface not found');
      }

      this.fetchOrder(() => {
        // ตรวจสอบว่ามีการสแกน QR_Order ส่งมาจากหน้า Login หรือไม่
        const autoOpenStr = sessionStorage.getItem('autoOpenOrder');
        if (autoOpenStr) {
          sessionStorage.removeItem('autoOpenOrder');
          try {
            const autoOrder = JSON.parse(autoOpenStr);
            if (autoOrder && autoOrder.PrescriptionNo) {
              if (this.isLevel0) {
                const userWards = (this.userInfo?.wardcode || '').split('|').map((w: string) => w.trim());
                const orderWard = String(autoOrder.WardCd || '').trim();
                if (userWards.length > 0 && !userWards.includes(orderWard) && !userWards.includes('W')) {
                  this.service.alert(
                    'warning',
                    'ไม่สามารถเข้าถึงใบสั่งยานี้ได้',
                    `ใบสั่งยานี้เป็นของหอผู้ป่วย (${autoOrder.WardName || autoOrder.WardCd}) ซึ่งไม่ใช่หอผู้ป่วยที่คุณมีสิทธิ์เข้าถึง`
                  );
                  return;
                }
              }
              this.getDetail(autoOrder, true);
            }
          } catch (e) {
            console.error('Error parsing autoOpenOrder', e);
          }
        }
      });

      // ดักจับเมื่อ modal ปิดลง: หากเป็นการสแกนด้วย order ให้กลับสู่หน้า home เลย ไม่ต้องกดอีก
      const _window: any = window;
      if (_window.$) {
        _window.$('#detailModal').off('hidden.bs.modal').on('hidden.bs.modal', () => {
          if (this.isOrderScan && !this.isNavigatingHome) {
            this.isNavigatingHome = true;
            sessionStorage.removeItem('isOrderScan');
            this.logOut();
          }
        });
      }
    } else {
      this.router.navigate(['/']);
    }
  }

  private scanBuffer: string = '';
  private lastKeyTime: number = 0;

  @HostListener('window:keydown', ['$event'])
  handleKeyboardScan(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    const now = Date.now();
    if (now - this.lastKeyTime > 250) {
      this.scanBuffer = '';
    }
    this.lastKeyTime = now;

    if (event.key === 'Enter') {
      const code = this.scanBuffer.trim();
      this.scanBuffer = '';
      if (code.length >= 2) {
        this.onScanOrder(code);
      }
    } else if (event.key.length === 1) {
      this.scanBuffer += event.key;
    }
  }

  onScanOrder(code: string): void {
    const raw = (code || '').trim();
    if (!raw) return;

    this.service.playSound('scan');
    this.isLoading = true;
    this.cdr.detectChanges();

    this.service.post('fetchOrderByQR', { qrCode: raw }).subscribe({
      next: (order) => {
        if (order && order.PrescriptionNo) {
          const userLevel = this.userInfo?.Level ?? this.userInfo?.level;
          const isLevel0 = (userLevel === 0 || userLevel === '0');
          if (isLevel0) {
            const userWards = (this.userInfo?.wardcode || '').split('|').map((w: string) => w.trim());
            const orderWard = String(order.WardCd || '').trim();
            if (userWards.length > 0 && !userWards.includes(orderWard) && !userWards.includes('W')) {
              this.isLoading = false;
              this.cdr.detectChanges();
              this.service.alert(
                'warning',
                'ไม่สามารถเข้าถึงใบสั่งยานี้ได้',
                `ใบสั่งยานี้เป็นของหอผู้ป่วย (${order.WardName || order.WardCd}) ซึ่งไม่ใช่หอผู้ป่วยที่คุณมีสิทธิ์เข้าถึง`
              );
              return;
            }
          }

          this.service.playSound('success');
          this.getDetail(order, false);
        } else {
          this.isLoading = false;
          this.cdr.detectChanges();
          this.service.alert('warning', 'ไม่พบใบสั่งยานี้', `รหัสที่สแกน: ${raw}`);
        }
      },
      error: (err: HttpErrorResponse) => {
        console.error(err);
        this.isLoading = false;
        this.cdr.detectChanges();
        this.service.alert('error', 'ไม่พบข้อมูลใบสั่งยา', `รหัสที่สแกน: ${raw}`);
      },
    });
  }

  toggleCalendar(event: Event): void {
    event.stopPropagation();
    this.showCalendar = !this.showCalendar;
    if (this.showCalendar) {
      this.showWardDropdown = false;
    }
  }

  closeCalendar(): void {
    this.showCalendar = false;
  }

  toggleWardDropdown(event: Event): void {
    event.stopPropagation();
    this.showWardDropdown = !this.showWardDropdown;
    if (this.showWardDropdown) {
      this.showCalendar = false;
      this.wardSearchQuery = '';
    }
  }

  closeWardDropdown(): void {
    this.showWardDropdown = false;
    this.wardSearchQuery = '';
  }

  selectWard(wardCode: string): void {
    this.service.playSound('click');
    this.selectedWard = wardCode;
    this.showWardDropdown = false;
    this.wardSearchQuery = '';
    this.fetchOrder();
  }

  onCalendarDateChange(date: Date): void {
    this.service.playSound('click');
    this.selectedDateObj = date;
    this.selectedDate = moment(date).format('YYYY-MM-DD');
    this.campaign.get('picker')?.setValue(date);
    this.showCalendar = false;
    if (this.userInfo) {
      this.fetchOrder();
    }
  }

  dateChange(event: any): void {
    this.service.playSound('click');
    const val = event?.value ?? event?.target?.value;
    if (val) {
      const d = new Date(val);
      this.selectedDateObj = d;
      this.selectedDate = moment(d).format('YYYY-MM-DD');
      this.campaign.get('picker')?.setValue(d);
      if (this.userInfo) {
        this.fetchOrder();
      }
    }
  }

  setToday(): void {
    this.service.playSound('click');
    const today = new Date();
    this.selectedDateObj = today;
    this.campaign.get('picker')?.setValue(today);
    this.selectedDate = moment(today).format('YYYY-MM-DD');
    this.showCalendar = false;
    if (this.userInfo) {
      this.fetchOrder();
    }
  }

  changeDateByOffset(offsetDays: number): void {
    this.service.playSound('click');
    const current = moment(this.selectedDate, 'YYYY-MM-DD');
    const newDate = current.add(offsetDays, 'days').toDate();
    this.selectedDateObj = newDate;
    this.campaign.get('picker')?.setValue(newDate);
    this.selectedDate = moment(newDate).format('YYYY-MM-DD');
    if (this.userInfo) {
      this.fetchOrder();
    }
  }

  fetchWards(): void {
    this.service.get('wards').subscribe({
      next: (res) => {
        if (res && Array.isArray(res.data)) {
          this.wardList = res.data;
        } else if (Array.isArray(res)) {
          this.wardList = res;
        }
      },
      error: (err) => console.error('Error fetching wards:', err),
    });
  }

  onWardChange(wardCode: string): void {
    this.service.playSound('click');
    this.selectedWard = wardCode;
    this.fetchOrder();
  }

  switchTab(tab: string): void {
    this.service.playSound('click');
    this.activeTab = tab;
  }

  refreshOrders(): void {
    this.service.playSound('click');
    this.isRefreshing = true;
    this.fetchOrder(() => {
      this.isRefreshing = false;
      this.cdr.detectChanges();
    });
  }

  fetchOrder(callback?: () => void, showLoading: boolean = true): void {
    if (showLoading) {
      this.isLoading = true;
    }

    let wardCode = '';
    if (this.isLevel0) {
      let rawWard = this.userInfo?.wardcode ?? '';
      if (rawWard.includes('|')) {
        wardCode = rawWard
          .split('|')
          .map((code: string) => `'${code.trim()}'`)
          .join(',');
      } else if (rawWard) {
        wardCode = `'${rawWard.trim()}'`;
      } else {
        wardCode = "''";
      }
    } else {
      // Level 1 Admin can view all or filter by selected ward
      if (!this.selectedWard || this.selectedWard === 'W' || this.selectedWard === 'ALL') {
        wardCode = "'W'";
      } else {
        wardCode = `'${this.selectedWard.trim()}'`;
      }
    }

    let completedRequests = 0;
    const checkComplete = () => {
      completedRequests++;
      if (completedRequests >= 2) {
        if (showLoading) {
          this.isLoading = false;
        }
        if (callback) {
          callback();
        }
        this.cdr.detectChanges();
      }
    };

    this.service
      .post('fetchWaitOrder', {
        selectedDate: this.selectedDate,
        wardCode: wardCode,
        Level: this.isLevel0 ? 0 : 1,
      })
      .subscribe({
        next: (response) => {
          this.listWait = Array.isArray(response) ? response : [];
          if (this.dataWait) {
            this.dataWait.data = this.listWait;
          } else {
            this.dataWait = new MatTableDataSource(this.listWait);
          }
          if (this.paginWait) this.dataWait.paginator = this.paginWait;
          if (this.sortWait) this.dataWait.sort = this.sortWait;
          checkComplete();
        },
        error: (error: HttpErrorResponse) => {
          console.error(error);
          checkComplete();
        },
      });

    this.service
      .post('fetchSuccessOrder', {
        selectedDate: this.selectedDate,
        wardCode: wardCode,
        Level: this.isLevel0 ? 0 : 1,
      })
      .subscribe({
        next: (response) => {
          this.listDone = Array.isArray(response) ? response : [];
          if (this.dataDone) {
            this.dataDone.data = this.listDone;
          } else {
            this.dataDone = new MatTableDataSource(this.listDone);
          }
          if (this.paginDone) this.dataDone.paginator = this.paginDone;
          if (this.sortDone) this.dataDone.sort = this.sortDone;
          checkComplete();
        },
        error: (error: HttpErrorResponse) => {
          console.error(error);
          checkComplete();
        },
      });
  }

  getDetail(order: any, playSound: boolean = true): void {
    if (playSound) {
      this.service.playSound('click');
    }
    this.selectOrder = order;
    this.isLoading = true;
    this.cdr.detectChanges();

    if (!order || !order.PrescriptionNo) {
      this.isLoading = false;
      this.cdr.detectChanges();
      this.service.alert(
        'error',
        'ไม่พบเลขที่ใบสั่งยา',
        'กรุณาลองใหม่อีกครั้ง'
      );
      return;
    }

    this.service
      .post('fetchDetailOrder_V2', {
        prescriptionNo: this.selectOrder.PrescriptionNo,
      })
      .subscribe({
        next: (response) => {
          // กรองเฉพาะยาที่มีช่องในตู้ (BinID ไม่ว่าง) หากยาไม่มีในตู้จะไม่แสดง แต่ถ้ายาหมด (AvailableQty = 0) จะแสดงเหมือนเดิม
          const rawDetail = (Array.isArray(response) ? response : []).filter(
            (item) => item?.BinID !== null && item?.BinID !== undefined && item?.BinID !== ''
          );
          const detailWithAvailable = rawDetail.map((item) => ({
            ...item,
            AvailableQty: this.getAvailableQty(item),
          }));
          this.listDetail = this.selectDetailBySeqNo(detailWithAvailable);
          console.log('listDetail from DB:', this.listDetail);

          if (this.dataDetail) {
            this.dataDetail.data = [...this.listDetail];
          } else {
            this.dataDetail = new MatTableDataSource([...this.listDetail]);
          }
          setTimeout(() => {
            if (this.dataDetail) {
              this.dataDetail.paginator = this.paginDetail;
              this.dataDetail.sort = this.sortDetail;
            }
          });

          if (this.activeTab === 'wait') {
            const hasPendingItems = this.listDetail.some(
              (item) => !item.DispenseDatetime
            );
            const hasReceivableItems = this.listDetail.some(
              (item) => !item.DispenseDatetime && item.DispensedDose <= item.AvailableQty
            );

            // ปิด modal เมื่อ:
            // 1. รับยาครบทุกรายการแล้ว (!hasPendingItems)
            // 2. หรือหลังจากการกดรับยา (playSound === false) แล้วไม่มีรายการยาให้รับในตู้อีกแล้ว (!hasReceivableItems)
            const shouldCloseModal = !hasPendingItems || (!playSound && !hasReceivableItems);

            if (shouldCloseModal) {
              // จ่ายยาครบทุกรายการแล้ว หรือไม่มีรายการให้รับในตู้แล้ว
              this.listDetail = [];
              this.isLoading = false;
              this.cdr.detectChanges();
              if (_window.$) {
                _window.$(`#detailModal`).modal('hide');
                _window.$('.modal-backdrop').remove();
                _window.$('body').removeClass('modal-open');
              }

              if (this.isOrderScan) {
                // สแกนด้วย order (Kiosk): แจ้งเตือนเสร็จสิ้น แล้วกลับสู่หน้า home เลย ไม่ต้องกดอีก
                if (!this.isNavigatingHome) {
                  this.isNavigatingHome = true;
                  this.service.playSound('success');
                  this.service.alertTime(
                    'success',
                    'รับยาเสร็จสิ้น',
                    'ดำเนินการจ่ายยาครบทุกรายการแล้ว กำลังกลับสู่หน้าหลัก...'
                  );
                  sessionStorage.removeItem('isOrderScan');
                  setTimeout(() => {
                    this.logOut();
                  }, 1200);
                }
              } else {
                // Flow เดิมของ User (เจ้าหน้าที่): ดึงข้อมูลรายการรอจ่ายใหม่ อยู่หน้าเดิม ทำงานต่อได้ตามปกติ
                this.fetchOrder(undefined, false);
              }
            } else {
              this.isLoading = false;
              this.cdr.detectChanges();
              setTimeout(() => {
                _window.$(`#detailModal`).modal('show');
              }, 50);
            }
          } else {
            this.isLoading = false;
            this.cdr.detectChanges();
            setTimeout(() => {
              _window.$(`#detailModal`).modal('show');
            }, 50);
          }
        },
        error: (error: HttpErrorResponse) => {
          console.error('getDetail error:', error);
          this.isLoading = false;
          this.cdr.detectChanges();
          // แสดง alert เฉพาะกรณีผู้ใช้กดเปิด modal เอง (playSound === true)
          // หากเป็นการ refresh เบื้องหลังหลังจ่ายยา (playSound === false) ให้เงียบไว้ ไม่รบกวนผู้ใช้
          if (playSound) {
            if (error.status === 404) {
              this.service.alert('error', 'ไม่พบข้อมูลการสั่งยา', 'กรุณาลองใหม่อีกครั้ง');
            } else {
              this.service.alert('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'กรุณาลองใหม่อีกครั้ง');
            }
          }
        },
      });
  }

  private selectDetailBySeqNo(items: any[]): any[] {
    if (!Array.isArray(items) || items.length === 0) {
      return [];
    }

    const groups = new Map<string, any[]>();
    items.forEach((item, index) => {
      const key =
        item?.SeqNo !== null && item?.SeqNo !== undefined
          ? String(item.SeqNo)
          : `__index_${index}`;
      const group = groups.get(key);
      if (group) {
        group.push(item);
      } else {
        groups.set(key, [item]);
      }
    });

    const result: any[] = [];
    groups.forEach((group) => {
      result.push(this.allocateOrPickBinForSeq(group));
    });

    return result;
  }

  /**
   * เลือกรางยาสำหรับ 1 SeqNo:
   * 1. ถ้ารางเดียวมีพอ -> เลือก 1 รางที่ดีที่สุดตามเดิม
   * 2. ถ้ารางเดียวไม่พอ -> ลองรวมหลายราง; ถ้ารวมแล้วครบ DispensedDose ให้จัดสรรข้ามราง
   * 3. ถ้ารวมแล้วยังไม่พอ -> คืนค่ารางเดียวตาม flow เดิม (ไม่พร้อมจ่าย)
   */
  private allocateOrPickBinForSeq(items: any[]): any {
    if (!items || items.length === 0) {
      return null;
    }
    if (items.length === 1) {
      return items[0];
    }

    const dose = this.toNumber(items[0]?.DispensedDose);
    const hasSingleEnough = items.some(
      (item) => this.getAvailableQty(item) >= dose
    );
    if (hasSingleEnough || dose <= 0) {
      return this.pickBestBinForSeq(items);
    }

    const availableBins = items
      .filter((item) => this.getAvailableQty(item) > 0 && this.toNumber(item?.In_Qty) > 0)
      .sort((a, b) => {
        const packA = this.toNumber(a?.pack) > 0 ? this.toNumber(a?.pack) : 1;
        const packB = this.toNumber(b?.pack) > 0 ? this.toNumber(b?.pack) : 1;
        if (packB !== packA) {
          return packB - packA;
        }
        const qtyA = this.toNumber(a?.In_Qty);
        const qtyB = this.toNumber(b?.In_Qty);
        if (qtyA !== qtyB) {
          return qtyA - qtyB;
        }
        return this.toNumber(a?.BinID) - this.toNumber(b?.BinID);
      });

    let remaining = dose;
    const allocatedBins: any[] = [];
    let allocatedTotal = 0;

    for (const bin of availableBins) {
      const packSize = this.toNumber(bin?.pack) > 0 ? this.toNumber(bin?.pack) : 1;
      const boxQty = this.toNumber(bin?.In_Qty);
      if (remaining >= packSize && boxQty > 0) {
        const maxUsable = Math.floor(remaining / packSize);
        const actualUse = Math.min(maxUsable, boxQty);
        if (actualUse > 0) {
          const usedAmount = actualUse * packSize;
          allocatedBins.push({
            ...bin,
            allocateBoxes: actualUse,
            allocateQty: usedAmount,
          });
          allocatedTotal += usedAmount;
          remaining -= usedAmount;
          if (remaining <= 0) {
            break;
          }
        }
      }
    }

    if (remaining <= 0 && allocatedBins.length > 0) {
      const primary = allocatedBins[0];
      return {
        ...primary,
        BinID: allocatedBins.map((b) => String(b.BinID).trim()).join(', '),
        AvailableQty: allocatedTotal,
        allocatedBins,
      };
    }

    return this.pickBestBinForSeq(items);
  }

  private pickBestBinForSeq(items: any[]): any {
    if (!items || items.length === 0) {
      return null;
    }
    if (items.length === 1) {
      return items[0];
    }

    const dose = this.toNumber(items[0]?.DispensedDose);
    const enoughQty = items.filter(
      (item) => this.getAvailableQty(item) >= dose
    );
    const candidates = enoughQty.length > 0 ? enoughQty : items;

    const eligiblePack = candidates.filter((item) => {
      const pack = this.toNumber(item?.pack);
      return pack > 0 && pack <= dose;
    });
    const pool = eligiblePack.length > 0 ? eligiblePack : candidates;

    const sorted = [...pool].sort((a, b) => {
      const packA = this.toNumber(a?.pack);
      const packB = this.toNumber(b?.pack);
      const countA =
        packA > 0 && dose > 0 ? Math.ceil(dose / packA) : Number.POSITIVE_INFINITY;
      const countB =
        packB > 0 && dose > 0 ? Math.ceil(dose / packB) : Number.POSITIVE_INFINITY;

      if (countA !== countB) {
        return countA - countB;
      }
      if (packA !== packB) {
        return packA - packB;
      }

      const qtyA = this.toNumber(a?.In_Qty);
      const qtyB = this.toNumber(b?.In_Qty);
      if (qtyA !== qtyB) {
        return qtyA - qtyB;
      }

      const binA = this.toNumber(a?.BinID);
      const binB = this.toNumber(b?.BinID);
      return binA - binB;
    });

    return sorted[0];
  }

  private toNumber(value: any): number {
    const num = Number(value);
    return Number.isFinite(num) ? num : 0;
  }

  private getAvailableQty(item: any): number {
    const qty = this.toNumber(item?.In_Qty);
    const pack = this.toNumber(item?.pack);
    if (pack > 0) {
      return pack * qty;
    }
    return qty;
  }

  // submitPrint(): void {
  //   this.service
  //     .post('updatePrint', { prescriptionNo: this.selectOrder.PrescriptionNo })
  //     .subscribe({
  //       next: (response) => {
  //         console.log(response);
  //         // _window.$(`#detailModal`).modal('hide');
  //         this.service.alert(
  //           'success',
  //           'ส่งรายการสำเร็จ',
  //           'กรุณารอรับยาสักครู่'
  //         );
  //       },
  //       error: (error: HttpErrorResponse) => {
  //         console.error(error);
  //         this.isLoading = false;
  //       },
  //     });

  //   this.service.generatePdf(this.selectOrder, this.detailOrder).subscribe({
  //     next: (response) => {
  //       console.log(response);
  //       _window.$(`#detailModal`).modal('hide');
  //       this.service.alert('success', 'ส่งรายการสำเร็จ', 'กรุณารอรับยาสักครู่');
  //     },
  //     error: (error) => {
  //       console.error('Error generating PDF:', error);
  //       // this.service.alert(
  //       //   'error',
  //       //   'ไม่สามารถสร้าง PDF ได้',
  //       //   'กรุณาลองใหม่อีกครั้ง'
  //       // );
  //     },
  //   });
  // }

  async sendPrint(): Promise<void> {
    // console.log(this.selectOrder);
    // console.log(this.selectItem);

    let print_slip = [
      {
        confrim: '',
        frequencycode: '',
        prescriptionNo: this.selectOrder?.PrescriptionNo ?? '',
        patientname: this.selectOrder?.PatientName ?? '',
        hn: this.selectOrder?.Hn ?? '',
        an: this.selectOrder?.An ?? '',
        orderitemname: this.selectItem?.DrugName ?? '',
        orderqty: this.selectItem?.DispensedDose ?? '',
        freetext1: this.selectItem?.Freetext1 ?? '',
        freetext2: this.selectItem?.Freetext2 ?? '',
        freetext3: this.selectItem?.Freetext3 ?? '',
        freetext4: this.selectItem?.Freetext4 ?? '',
        freetext5: this.selectItem?.Freetext5 ?? '',
        alltimedetailcode: this.selectItem?.AllTimeCodes ?? '',
        timedetailcode: this.selectItem?.timecode ?? '',
        timecode: this.selectItem?.Freq_Desc_Code ?? '',
        orderitemnameTH: this.selectItem?.orderitemnameTH ?? '',
        wardname: this.selectOrder?.WardName ?? '',
        bedcode: this.selectOrder?.BedNo ?? '',
      },
    ];

    // console.log(print_slip);

    this.service.generatePdf(print_slip).subscribe({
      next: (response) => {
        // console.log(response);
      },
      error: (error) => {
        console.error('Error generating PDF:', error);
      },
    });

    if (
      this.getAvailableQty(this.selectItem) <
      this.toNumber(this.selectItem?.DispensedDose)
    ) {
      let print_slip_again = [
        {
          confrim: '',
          frequencycode: '',
          prescriptionNo: this.selectOrder?.PrescriptionNo ?? '',
          patientname: this.selectOrder?.PatientName ?? '',
          hn: this.selectOrder?.Hn ?? '',
          an: this.selectOrder?.An ?? '',
          orderitemname: this.selectItem?.DrugName ?? '',
          orderqty: this.selectItem?.DispensedDose ?? '',
          freetext1: 'รับยาที่ห้องยา',
          freetext2: '',
          freetext3: '',
          freetext4: '',
          freetext5: '',
          alltimedetailcode: this.selectItem?.AllTimeCodes ?? '',
          timedetailcode: this.selectItem?.timecode ?? '',
          timecode: this.selectItem?.Freq_Desc_Code ?? '',
          orderitemnameTH: this.selectItem?.orderitemnameTH ?? '',
          wardname: this.selectOrder?.WardName ?? '',
          bedcode: this.selectOrder?.BedNo ?? '',
        },
      ];

      this.service.generatePdf(print_slip_again).subscribe({
        next: (response) => {
          // console.log(response);
        },
        error: (error) => {
          console.error('Error generating PDF:', error);
        },
      });
    }
  }

  private parseRowCol(item: any): { row: number; col: number } {
    let row = Number(item?.row ?? item?.Row ?? 0);
    let col = Number(item?.column ?? item?.Column ?? 0);
    const rawBin = item?.allocatedBins?.[0]?.BinID ?? item?.BinID;
    if ((!row || !col) && rawBin) {
      const binStr = String(rawBin).split(',')[0].trim();
      if (binStr.length >= 3) {
        row = parseInt(binStr.substring(0, binStr.length - 2), 10) || 1;
        col = parseInt(binStr.substring(binStr.length - 2), 10) || 1;
      } else if (binStr.length === 2) {
        row = parseInt(binStr[0], 10) || 1;
        col = parseInt(binStr[1], 10) || 1;
      }
    }
    return { row: row || 1, col: col || 1 };
  }

  async sendItem(item: any): Promise<void> {
    this.selectItem = item;
    this.checkDispenseRetries = 0;

    const { row, col } = this.parseRowCol(item);

    const data = {
      PrescriptionNo: this.selectOrder.PrescriptionNo,
      SeqNo: this.selectItem.SeqNo,
      check: 1,
      userPrint: this.userInfo?.UserId || 'KIOSK',
      warddesc: this.selectOrder?.WardName ?? this.selectOrder?.wardname ?? '',
      wardcode: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
      WardCd: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
      bedno: this.selectOrder?.BedNo ?? this.selectOrder?.bedno ?? '',
      patientName: this.selectOrder?.PatientName ?? '',
      hn: this.selectOrder?.Hn ?? '',
      row: row || 1,
      column: col || 1,
      drugMax: Number(item?.drugMax ?? item?.DrugMax ?? 5),
      DrugCd: item?.DrugCd ?? item?.drugCode ?? item?.drugcd ?? ''
    };

    if (window.Android && window.Android.receiveJson) {
      const json = JSON.stringify(data);
      window.Android.receiveJson(json);
    } else {
      console.warn('Android interface not found');
    }

    this.isLoading = true;
    this.cdr.detectChanges();
    await this.sendPrint();

    const pNo = item?.PrescriptionNo || this.selectOrder?.PrescriptionNo;
    const seq = item?.SeqNo ?? this.selectItem?.SeqNo;

    this.service
      .post('itemPrint', {
        prescriptionNo: pNo,
        SeqNo: seq,
        UserId: this.userInfo?.UserId || 'KIOSK',
      })
      .subscribe({
        next: (response) => {
          item.PrintDatetime = new Date().toISOString();
          if (this.selectItem) {
            this.selectItem.PrintDatetime = item.PrintDatetime;
          }
          this.cdr.detectChanges();

          // เรียก API อัพเดทสถานะ item-floorstock ไปยังระบบ HOS
          this.callHosItemFloorStock(pNo, seq);

          // เริ่มเช็คสถานะตู้ยา "หลังจาก" บันทึก itemPrint สำเร็จแล้ว
          this.checkDispense(seq);
        },
        error: (error: HttpErrorResponse) => {
          console.error('itemPrint error:', error);
          this.callHosItemFloorStock(pNo, seq);
          this.checkDispense(seq);
        },
      });
  }

  async dispenItem(item: any): Promise<void> {
    this.selectItem = item;
    this.checkDispenseRetries = 0;
    this.isLoading = true;
    this.cdr.detectChanges();

    await this.sendPrint();

    const pNo = item?.PrescriptionNo || this.selectOrder?.PrescriptionNo;
    const seq = item?.SeqNo ?? this.selectItem?.SeqNo;

    this.service
      .post('itemDispen', {
        prescriptionNo: pNo,
        SeqNo: seq,
        UserId: this.userInfo?.UserId || 'KIOSK',
      })
      .subscribe({
        next: (response) => {
          item.DispenseDatetime = new Date().toISOString();
          if (this.selectItem) {
            this.selectItem.DispenseDatetime = item.DispenseDatetime;
          }
          this.cdr.detectChanges();

          // เรียก API อัพเดทสถานะ item-floorstock ไปยังระบบ HOS
          this.callHosItemFloorStock(pNo, seq);

          // เริ่มเช็คสถานะตู้ยา "หลังจาก" บันทึก itemDispen สำเร็จแล้ว
          this.checkDispense(seq);
        },
        error: (error: HttpErrorResponse) => {
          console.error(error);
          this.isLoading = false;
          this.cdr.detectChanges();
          this.service.alert(
            'error',
            'ส่งรายการยาไม่สำเร็จ',
            'กรุณาลองใหม่อีกครั้ง'
          );
        },
      });
  }

  getReadyCount(): number {
    if (!Array.isArray(this.listDetail)) return 0;
    return this.listDetail.filter(
      (item) => !item.DispenseDatetime && item.DispensedDose <= item.AvailableQty
    ).length;
  }

  async sendAll(): Promise<void> {
    const readyItems = (this.listDetail || []).filter(
      (item) => !item.DispenseDatetime && item.DispensedDose <= item.AvailableQty
    );

    if (readyItems.length === 0) {
      this.service.alert('warning', 'ไม่พบรายการยาที่พร้อมจ่ายในตู้', '');
      return;
    }

    this.service.playSound('click');
    this.isLoading = true;
    this.checkDispenseRetries = 0;
    this.cdr.detectChanges();

    const itemsPayload = readyItems.map((item) => {
      const { row: r, col: c } = this.parseRowCol(item);
      return {
        PrescriptionNo: this.selectOrder.PrescriptionNo,
        SeqNo: item?.SeqNo,
        row: r || 1,
        column: c || 1,
        drugMax: Number(item?.drugMax ?? item?.DrugMax ?? 5),
        DrugCd: item?.DrugCd ?? item?.drugCode ?? item?.drugcd ?? '',
        warddesc: this.selectOrder?.WardName ?? this.selectOrder?.wardname ?? '',
        wardcode: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
        WardCd: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
        bedno: this.selectOrder?.BedNo ?? this.selectOrder?.bedno ?? '',
        patientName: this.selectOrder?.PatientName ?? '',
        hn: this.selectOrder?.Hn ?? '',
      };
    });

    const data = {
      PrescriptionNo: this.selectOrder.PrescriptionNo,
      SeqNo: '',
      check: 1,
      userPrint: this.userInfo?.UserId || 'KIOSK',
      warddesc: this.selectOrder?.WardName ?? this.selectOrder?.wardname ?? '',
      wardcode: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
      WardCd: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
      bedno: this.selectOrder?.BedNo ?? this.selectOrder?.bedno ?? '',
      patientName: this.selectOrder?.PatientName ?? '',
      hn: this.selectOrder?.Hn ?? '',
      items: itemsPayload
    };

    if (window.Android && window.Android.receiveJson) {
      const json = JSON.stringify(data);
      window.Android.receiveJson(json);
    } else {
      console.warn('Android interface not found');
    }

    let completedCount = 0;
    for (const item of readyItems) {
      this.selectItem = item;
      await this.sendPrint();

      const pNo = item?.PrescriptionNo || this.selectOrder?.PrescriptionNo;
      const seq = item?.SeqNo;

      this.service
        .post('itemPrint', {
          prescriptionNo: pNo,
          SeqNo: seq,
          UserId: this.userInfo?.UserId || 'KIOSK',
        })
        .subscribe({
          next: (response) => {
            item.PrintDatetime = new Date().toISOString();
            this.cdr.detectChanges();

            // เรียก API อัพเดทสถานะ item-floorstock ไปยังระบบ HOS
            this.callHosItemFloorStock(pNo, seq);

            completedCount++;
            if (completedCount === readyItems.length) {
              this.checkDispense('');
            }
          },
          error: (error: HttpErrorResponse) => {
            console.error(error);
            completedCount++;
            if (completedCount === readyItems.length) {
              this.checkDispense('');
            }
          },
        });
    }
  }

  /**
   * เรียก API อัพเดทสถานะ item-floorstock ไปยังระบบ HOS (192.168.96.5/api/hos/item-floorstock)
   * ข้อมูลจริงจากการรับยา: PrescriptionNo, SeqNo
   */
  callHosItemFloorStock(prescriptionNo: string, seqNo: any): void {
    if (!prescriptionNo || seqNo === null || seqNo === undefined || String(seqNo).trim() === '') {
      console.warn('[HOS FloorStock] Missing PrescriptionNo or SeqNo:', { prescriptionNo, seqNo });
      return;
    }

    const payload = {
      PrescriptionNo: String(prescriptionNo).trim(),
      SeqNo: isNaN(Number(seqNo)) ? seqNo : Number(seqNo),
    };

    console.log('[HOS FloorStock] >>> Sending Item-FloorStock update:', payload);

    this.service.updateHosItemFloorStock(payload).subscribe({
      next: (res) => {
        console.log('[HOS FloorStock] <<< Update success:', res);
        this.service.logClient(
          'INFO',
          'HOS_FLOORSTOCK',
          `Updated status for Rx #${payload.PrescriptionNo} Seq #${payload.SeqNo}`,
          res
        );
      },
      error: (err) => {
        console.error('[HOS FloorStock] <<< Update failed:', err);
        this.service.logClient(
          'ERROR',
          'HOS_FLOORSTOCK',
          `Failed to update status for Rx #${payload.PrescriptionNo} Seq #${payload.SeqNo}`,
          err?.message || err
        );
      },
    });
  }

  async printAgian(item: any): Promise<void> {
    this.selectItem = item;
    await this.sendPrint();

    try {
      let rawBin = item?.BinID ?? item?.binId ?? item?.binID ?? '';
      if (!rawBin && item?.row && item?.column) {
        rawBin = `${item.row}0${item.column}`;
      }
      if (rawBin && String(rawBin).length === 2 && !isNaN(Number(rawBin))) {
        rawBin = `${String(rawBin)[0]}0${String(rawBin)[1]}`;
      }

      const printPayload = {
        action: 'print',
        rotate180: true,
        prescriptionNo: this.selectOrder?.PrescriptionNo ?? '',
        hn: this.selectOrder?.Hn ?? '',
        patientName: this.selectOrder?.PatientName ?? '',
        warddesc: this.selectOrder?.WardName ?? this.selectOrder?.wardname ?? '',
        wardcode: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
        WardCd: this.selectOrder?.WardCd ?? this.selectOrder?.wardcode ?? '',
        bedno: this.selectOrder?.BedNo ?? this.selectOrder?.bedno ?? '',
        drugName: item?.DrugName ?? item?.orderitemname ?? '',
        instruction: item?.InstructionName ?? item?.Freetext1 ?? '',
        InstructionName: item?.InstructionName ?? item?.Freetext1 ?? '',
        freq: item?.Freq_Desc ?? item?.Freetext2 ?? '',
        Freq_Desc: item?.Freq_Desc ?? item?.Freetext2 ?? '',
        warning: item?.Freetext5 || item?.warning || item?.Warning || (item?.Freetext4 && item.Freetext4.length > 6 && !item.Freetext4.startsWith('ชั้น') ? item.Freetext4 : '') || '',
        categoryCode: item?.Zone || item?.categoryCode || (item?.Freetext4 ? item.Freetext4.split(' ')[0] : '') || 'B',
        Freetext1: item?.Freetext1 ?? '',
        Freetext2: item?.Freetext2 ?? '',
        Freetext3: item?.Freetext3 ?? '',
        Freetext4: item?.Freetext4 ?? '',
        Freetext5: item?.Freetext5 ?? '',
        binId: rawBin || '102',
        qty: item?.DispensedDose ? String(item.DispensedDose) : (item?.orderqty ? String(item.orderqty) : '1'),
        unit: item?.DrugUnit ?? item?.OrderUnit ?? item?.orderunit ?? item?.DispensedUnit ?? 'VIAL',
        index: `${item?.SeqNo || 1}/${this.listDetail?.length || 1}`,
        edType: item?.ED ?? 'ED',
        stockName: 'FloorStock-IPD',
      };
      const jsonStr = JSON.stringify(printPayload);
      const _window: any = window;
      if (_window.Android) {
        if (typeof _window.Android.printPrescription === 'function') {
          _window.Android.printPrescription(jsonStr);
        } else if (typeof _window.Android.receiveJson === 'function') {
          _window.Android.receiveJson(jsonStr);
        }
      } else {
        console.warn('Android printer interface not found');
      }
    } catch (err) {
      console.error('Error invoking Android print:', err);
    }
  }

  private checkDispenseRetries: number = 0;

  checkDispense(targetSeq?: any): void {
    const seq = targetSeq !== undefined ? targetSeq : (this.selectItem?.SeqNo ?? '');
    this.service
      .post('checkDispense', {
        prescriptionNo: this.selectOrder?.PrescriptionNo,
        SeqNo: seq,
      })
      .subscribe({
        next: (response) => {
          if (response && response.length > 0) {
            this.isLoading = false;
            this.checkDispenseRetries = 0;
            this.fetchOrder(undefined, false);
            this.getDetail(this.selectOrder, false);
          } else if (this.checkDispenseRetries < 30) {
            this.checkDispenseRetries++;
            setTimeout(() => {
              this.checkDispense(seq);
            }, 1000);
          } else {
            this.isLoading = false;
            this.checkDispenseRetries = 0;
            this.cdr.detectChanges();
            this.service.playSound('error');
            this.service.alert(
              'error',
              'จ่ายยาไม่สำเร็จ',
              'ไม่ได้รับการยืนยันจากตู้ยาภายในเวลาที่กำหนด กรุณาตรวจสอบตู้ยา'
            );
            this.fetchOrder(undefined, false);
          }
        },
        error: (error: HttpErrorResponse) => {
          console.error('checkDispense error:', error);
          if (this.checkDispenseRetries < 30) {
            this.checkDispenseRetries++;
            setTimeout(() => {
              this.checkDispense(seq);
            }, 1000);
          } else {
            this.isLoading = false;
            this.checkDispenseRetries = 0;
            this.cdr.detectChanges();
            this.service.playSound('error');
            this.service.alert(
              'error',
              'จ่ายยาไม่สำเร็จ',
              'ไม่สามารถตรวจสอบสถานะตู้ยาได้ กรุณาลองใหม่อีกครั้ง'
            );
            this.fetchOrder(undefined, false);
          }
        },
      });
  }

  handleCloseModal(): void {
    const _window: any = window;
    if (_window.$) {
      _window.$('#detailModal').modal('hide');
      _window.$('.modal-backdrop').remove();
      _window.$('body').removeClass('modal-open');
    }

    if (this.isOrderScan) {
      if (!this.isNavigatingHome) {
        this.isNavigatingHome = true;
        sessionStorage.removeItem('isOrderScan');
        this.logOut();
      }
    } else {
      // Flow เดิมของ User (เจ้าหน้าที่): ปิด modal แล้วดึงข้อมูลใหม่ อยู่หน้าเดิมทำงานต่อ
      this.fetchOrder();
    }
  }

  closeModalAndGoHome(): void {
    this.handleCloseModal();
  }

  logOut(): void {
    const _window: any = window;
    if (_window.$) {
      _window.$('#detailModal').modal('hide');
      _window.$('.modal-backdrop').remove();
      _window.$('body').removeClass('modal-open');
    }
    this.service.playSound('click');
    const data = {
      PrescriptionNo: null,
      SeqNo: null,
      check: 2,
      userPrint: null,
    };

    if (window.Android && window.Android.receiveJson) {
      const json = JSON.stringify(data);
      window.Android.receiveJson(json);
    } else {
      console.warn('Android interface not found');
    }

    sessionStorage.removeItem('userInfo');
    sessionStorage.removeItem('autoOpenOrder');
    sessionStorage.removeItem('isOrderScan');
    this.router.navigate(['/']);
  }

  goBack(): void {
    this.service.playSound('click');
    this.location.back();
  }

  ngOnDestroy(): void {
    if (this.dispenseInterval) {
      clearInterval(this.dispenseInterval);
      this.dispenseInterval = null;
    }
  }
}