import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isValidInternationalPhone } from '@logistics/validation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { PhoneInput } from '@/components/ui/PhoneInput';
import {
  FieldError,
  fieldInputClass,
  parseApiError,
  ValidationAlert,
} from '@/components/ui/FormFeedback';
import { apiRequest } from '@/lib/apiClient';

type ShipmentFormKeys =
  | 'senderName'
  | 'senderPhone'
  | 'pickupAddress'
  | 'originCity'
  | 'originState'
  | 'originPostalCode'
  | 'receiverName'
  | 'receiverPhone'
  | 'destinationAddress'
  | 'destinationCity'
  | 'destinationState'
  | 'destinationPostalCode'
  | 'parcelDescription'
  | 'weightLbs'
  | 'packageQuantity'
  | 'codAmountUsd';

export function CreateShipmentPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState({
    bookingId: searchParams.get('bookingId') ?? '',
    customerName: searchParams.get('customerName') ?? '',
    shipmentType: 'PARCEL',
    selectedService: 'STANDARD',
    paymentType: 'PREPAID',
    codAmountUsd: '0',
    freightFeeUsd: '18.50',
    senderName: '',
    senderPhone: '+1 (212) 555-0140',
    pickupAddress: '',
    originCity: 'New York',
    originState: 'New York',
    originPostalCode: '10001',
    receiverName: '',
    receiverPhone: '+1 (312) 555-0188',
    destinationAddress: '',
    destinationCity: 'Chicago',
    destinationState: 'Illinois',
    destinationPostalCode: '60601',
    parcelDescription: 'E-commerce Parcel',
    weightLbs: '3.5',
    lengthIn: '10',
    widthIn: '8',
    heightIn: '6',
    packageQuantity: '1',
    pickupScheduleAt: '',
    deliveryInstructions: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ShipmentFormKeys, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const update = (patch: Partial<typeof form>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    const keys = Object.keys(patch) as ShipmentFormKeys[];
    setFieldErrors((prev) => {
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
  };

  const validate = (): Partial<Record<ShipmentFormKeys, string>> => {
    const errs: Partial<Record<ShipmentFormKeys, string>> = {};
    if (form.senderName.trim().length < 2) errs.senderName = 'Sender name is required.';
    if (!isValidInternationalPhone(form.senderPhone)) {
      errs.senderPhone = 'Valid sender phone with country code is required.';
    }
    if (form.pickupAddress.trim().length < 4)
      errs.pickupAddress = 'Pickup street address is required.';
    if (!form.originCity.trim()) errs.originCity = 'Origin city is required.';
    if (!form.originState.trim()) errs.originState = 'Origin state is required.';
    if (!form.originPostalCode.trim()) errs.originPostalCode = 'Origin ZIP code is required.';

    if (form.receiverName.trim().length < 2) errs.receiverName = 'Receiver name is required.';
    if (!isValidInternationalPhone(form.receiverPhone)) {
      errs.receiverPhone = 'Valid receiver phone with country code is required.';
    }
    if (form.destinationAddress.trim().length < 4) {
      errs.destinationAddress = 'Destination street address is required.';
    }
    if (!form.destinationCity.trim()) errs.destinationCity = 'Destination city is required.';
    if (!form.destinationState.trim())
      errs.destinationState = 'Destination state is required.';
    if (!form.destinationPostalCode.trim()) {
      errs.destinationPostalCode = 'Destination ZIP code is required.';
    }

    if (form.parcelDescription.trim().length < 2) {
      errs.parcelDescription = 'Parcel description is required.';
    }
    if (!form.weightLbs || Number(form.weightLbs) <= 0) {
      errs.weightLbs = 'Weight must be greater than 0 lbs.';
    }
    if (!form.packageQuantity || Number(form.packageQuantity) < 1) {
      errs.packageQuantity = 'Quantity must be at least 1.';
    }
    if (form.paymentType === 'COD' && Number(form.codAmountUsd) <= 0) {
      errs.codAmountUsd = 'COD amount must be greater than $0.';
    }

    return errs;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDetails([]);

    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError('Please complete all required shipment fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ id: string }>('/shipments', {
        method: 'POST',
        body: JSON.stringify({
          ...(form.bookingId ? { bookingId: form.bookingId } : {}),
          customerName: form.customerName || form.senderName.trim(),
          shipmentType: form.shipmentType,
          selectedService: form.selectedService,
          paymentType: form.paymentType,
          codAmountUsd: Number(form.codAmountUsd || 0),
          freightFeeUsd: Number(form.freightFeeUsd || 15),
          senderName: form.senderName.trim(),
          senderPhone: form.senderPhone.trim(),
          pickupAddress: form.pickupAddress.trim(),
          originCity: form.originCity.trim(),
          originState: form.originState.trim(),
          originPostalCode: form.originPostalCode.trim(),
          receiverName: form.receiverName.trim(),
          receiverPhone: form.receiverPhone.trim(),
          destinationAddress: form.destinationAddress.trim(),
          destinationCity: form.destinationCity.trim(),
          destinationState: form.destinationState.trim(),
          destinationPostalCode: form.destinationPostalCode.trim(),
          parcelDescription: form.parcelDescription.trim(),
          weightLbs: Number(form.weightLbs),
          lengthIn: Number(form.lengthIn || 0),
          widthIn: Number(form.widthIn || 0),
          heightIn: Number(form.heightIn || 0),
          packageQuantity: Number(form.packageQuantity),
          pickupScheduleAt: form.pickupScheduleAt
            ? new Date(form.pickupScheduleAt).toISOString()
            : undefined,
          deliveryInstructions: form.deliveryInstructions || undefined,
        }),
      });
      navigate(`/app/shipments/${res.data.id}`);
    } catch (err) {
      const parsed = parseApiError(err, 'Shipment creation failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Shipment"
        subtitle="Generates concurrency-safe shipment reference and tracking number."
        breadcrumbs={[
          { label: 'Operations', to: '/dashboard' },
          { label: 'Shipments', to: '/app/shipments' },
          { label: 'Create' },
        ]}
        backTo={{ label: 'Back to Shipments', to: '/app/shipments' }}
      />

      <ValidationAlert error={error} details={errorDetails} />

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Sender & Pickup Details">
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <div>
                <input
                  placeholder="Sender Name *"
                  value={form.senderName}
                  onChange={(e) => update({ senderName: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.senderName), 'text-sm')}
                />
                <FieldError message={fieldErrors.senderName} />
              </div>
              <div>
                <PhoneInput
                  ariaLabel="Sender Phone"
                  value={form.senderPhone}
                  onChange={(val) => update({ senderPhone: val })}
                  hasError={Boolean(fieldErrors.senderPhone)}
                />
                <FieldError message={fieldErrors.senderPhone} />
              </div>
              <div className="sm:col-span-2">
                <input
                  placeholder="Pickup Address *"
                  value={form.pickupAddress}
                  onChange={(e) => update({ pickupAddress: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.pickupAddress), 'text-sm')}
                />
                <FieldError message={fieldErrors.pickupAddress} />
              </div>
              <div>
                <input
                  placeholder="Origin City *"
                  value={form.originCity}
                  onChange={(e) => update({ originCity: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.originCity), 'text-sm')}
                />
                <FieldError message={fieldErrors.originCity} />
              </div>
              <div>
                <input
                  placeholder="Origin State *"
                  value={form.originState}
                  onChange={(e) => update({ originState: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.originState), 'text-sm')}
                />
                <FieldError message={fieldErrors.originState} />
              </div>
              <div>
                <input
                  placeholder="Origin Postal *"
                  value={form.originPostalCode}
                  onChange={(e) => update({ originPostalCode: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.originPostalCode), 'text-sm')}
                />
                <FieldError message={fieldErrors.originPostalCode} />
              </div>
            </div>
          </Card>

          <Card title="Receiver & Destination Details">
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <div>
                <input
                  placeholder="Receiver Name *"
                  value={form.receiverName}
                  onChange={(e) => update({ receiverName: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.receiverName), 'text-sm')}
                />
                <FieldError message={fieldErrors.receiverName} />
              </div>
              <div>
                <PhoneInput
                  ariaLabel="Receiver Phone"
                  value={form.receiverPhone}
                  onChange={(val) => update({ receiverPhone: val })}
                  hasError={Boolean(fieldErrors.receiverPhone)}
                />
                <FieldError message={fieldErrors.receiverPhone} />
              </div>
              <div className="sm:col-span-2">
                <input
                  placeholder="Destination Address *"
                  value={form.destinationAddress}
                  onChange={(e) => update({ destinationAddress: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.destinationAddress), 'text-sm')}
                />
                <FieldError message={fieldErrors.destinationAddress} />
              </div>
              <div>
                <input
                  placeholder="Destination City *"
                  value={form.destinationCity}
                  onChange={(e) => update({ destinationCity: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.destinationCity), 'text-sm')}
                />
                <FieldError message={fieldErrors.destinationCity} />
              </div>
              <div>
                <input
                  placeholder="Destination State *"
                  value={form.destinationState}
                  onChange={(e) => update({ destinationState: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.destinationState), 'text-sm')}
                />
                <FieldError message={fieldErrors.destinationState} />
              </div>
              <div>
                <input
                  placeholder="Destination Postal *"
                  value={form.destinationPostalCode}
                  onChange={(e) => update({ destinationPostalCode: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.destinationPostalCode), 'text-sm')}
                />
                <FieldError message={fieldErrors.destinationPostalCode} />
              </div>
            </div>
          </Card>
        </div>

        <Card title="Parcel, Service & Payment">
          <div className="grid items-start gap-3 sm:grid-cols-4">
            <select
              value={form.shipmentType}
              onChange={(e) => update({ shipmentType: e.target.value })}
              className="rounded-lg border border-[#E6E3DC] bg-white px-3 py-2 text-sm"
            >
              <option value="PARCEL">PARCEL</option>
              <option value="DOCUMENT">DOCUMENT</option>
              <option value="CARGO_LCL">CARGO_LCL</option>
              <option value="CARGO_FCL">CARGO_FCL</option>
              <option value="BROKERED">BROKERED</option>
            </select>
            <select
              value={form.selectedService}
              onChange={(e) => update({ selectedService: e.target.value })}
              className="rounded-lg border border-[#E6E3DC] bg-white px-3 py-2 text-sm"
            >
              <option value="STANDARD">STANDARD</option>
              <option value="EXPRESS">EXPRESS</option>
              <option value="SAME_DAY">SAME_DAY</option>
              <option value="FREIGHT">FREIGHT</option>
            </select>
            <select
              value={form.paymentType}
              onChange={(e) => update({ paymentType: e.target.value })}
              className="rounded-lg border border-[#E6E3DC] bg-white px-3 py-2 text-sm"
            >
              <option value="PREPAID">PREPAID</option>
              <option value="COD">COD</option>
              <option value="CREDIT">CREDIT</option>
            </select>
            {form.paymentType === 'COD' ? (
              <div>
                <input
                  type="number"
                  placeholder="COD Amount (USD)"
                  value={form.codAmountUsd}
                  onChange={(e) => update({ codAmountUsd: e.target.value })}
                  className={fieldInputClass(Boolean(fieldErrors.codAmountUsd), 'text-sm')}
                />
                <FieldError message={fieldErrors.codAmountUsd} />
              </div>
            ) : (
              <input
                type="number"
                placeholder="Freight Fee (USD)"
                value={form.freightFeeUsd}
                onChange={(e) => update({ freightFeeUsd: e.target.value })}
                className={fieldInputClass(false, 'text-sm')}
              />
            )}

            <div className="sm:col-span-2">
              <input
                placeholder="Parcel Description *"
                value={form.parcelDescription}
                onChange={(e) => update({ parcelDescription: e.target.value })}
                className={fieldInputClass(Boolean(fieldErrors.parcelDescription), 'text-sm')}
              />
              <FieldError message={fieldErrors.parcelDescription} />
            </div>
            <div>
              <input
                type="number"
                step="0.01"
                placeholder="Weight (lbs) *"
                value={form.weightLbs}
                onChange={(e) => update({ weightLbs: e.target.value })}
                className={fieldInputClass(Boolean(fieldErrors.weightLbs), 'text-sm')}
              />
              <FieldError message={fieldErrors.weightLbs} />
            </div>
            <div>
              <input
                type="number"
                placeholder="Qty *"
                value={form.packageQuantity}
                onChange={(e) => update({ packageQuantity: e.target.value })}
                className={fieldInputClass(Boolean(fieldErrors.packageQuantity), 'text-sm')}
              />
              <FieldError message={fieldErrors.packageQuantity} />
            </div>

            <input
              type="number"
              placeholder="Length (in)"
              value={form.lengthIn}
              onChange={(e) => update({ lengthIn: e.target.value })}
              className={fieldInputClass(false, 'text-sm')}
            />
            <input
              type="number"
              placeholder="Width (in)"
              value={form.widthIn}
              onChange={(e) => update({ widthIn: e.target.value })}
              className={fieldInputClass(false, 'text-sm')}
            />
            <input
              type="number"
              placeholder="Height (in)"
              value={form.heightIn}
              onChange={(e) => update({ heightIn: e.target.value })}
              className={fieldInputClass(false, 'text-sm')}
            />
            <input
              type="datetime-local"
              value={form.pickupScheduleAt}
              onChange={(e) => update({ pickupScheduleAt: e.target.value })}
              className={fieldInputClass(false, 'text-sm')}
            />
          </div>

          <input
            placeholder="Delivery instructions (optional)"
            value={form.deliveryInstructions}
            onChange={(e) => update({ deliveryInstructions: e.target.value })}
            className="mt-3 w-full rounded-lg border border-[#E6E3DC] px-3 py-2 text-sm focus:border-[#E8501C] focus:outline-none"
          />
        </Card>

        <button
          type="submit"
          disabled={submitting}
          className="rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1F2937] disabled:opacity-60"
        >
          {submitting ? 'Generating Waybill...' : 'Create Shipment & Generate Waybill'}
        </button>
      </form>
    </div>
  );
}
