import { useEffect, useState, type FC, type ReactNode } from 'react'
import { PackageCheck } from 'lucide-react'
import { DatePickerField, TimeSelectField } from '../ui/date-time-field'
import type { CartDrawerViewModel } from './CartDrawerController'
import { DeliveryFillIcon, PickupFillIcon } from './StorefrontFulfilmentIcons'
import { useOrderSlotAvailability } from '../../hooks/useOrderSlotAvailability'
import { DeliveryPinPicker } from './DeliveryPinPicker'
import { DeliveryVehicleChoice } from './DeliveryVehicleChoice'
import { LANDMARK_MAX_LENGTH } from '../../domain/deliveryDetailsDomain'
import { findDistrict, findRegency, postalCodeFor } from '../../domain/wilayahDomain'
import { useWilayahZone } from '../../hooks/useWilayahZone'

const fieldClass = 'sf-field'
const textareaClass = 'sf-field sf-textarea'
const pickerClass = 'sf-field'

const CheckoutSection: FC<{ title: string; children: ReactNode }> = ({
  title,
  children,
}) => (
  <section>
    <h3 className="checkout-section-title font-medium leading-[0.96] text-black">{title}</h3>
    <div className="mt-4 space-y-4">{children}</div>
  </section>
)

const Field: FC<{ id?: string; label: string; required?: boolean; children: ReactNode }> = ({
  id,
  label,
  required,
  children,
}) => (
  <div className="space-y-2.5">
    <label htmlFor={id} className="block sf-type-2 font-medium leading-[1.2] text-black/68">
      {label}
      {required && <span className="ml-0.5 text-[#00813f]">*</span>}
    </label>
    {children}
  </div>
)

const AvailableTimeSelectField: FC<{
  branchId: string
  date: string
  openingSlots: string[]
  value: string
  onChange: (value: string) => void
}> = ({ branchId, date, openingSlots, value, onChange }) => {
  const { availableSlots, loading, error } = useOrderSlotAvailability({ branchId, date, openingSlots })

  useEffect(() => {
    if (!loading && value && !availableSlots.includes(value)) onChange('')
  }, [availableSlots, loading, onChange, value])

  return (
    <>
      <TimeSelectField
        value={value}
        onChange={onChange}
        placeholder={loading ? 'Checking…' : 'Pick time'}
        allowedSlots={availableSlots}
        disabled={!date || loading || availableSlots.length === 0}
        className={pickerClass}
      />
      {error && <p className="sf-type-1 leading-4 text-red-700">{error}</p>}
      {!loading && !error && date && openingSlots.length > 0 && availableSlots.length === 0 && (
        <p className="sf-type-1 leading-4 text-black/55">No available times left for this date.</p>
      )}
    </>
  )
}

/** Expedition parcels need a ship date only; the first free slot of that day is taken. */
const ExpeditionShipTime: FC<{
  branchId: string
  date: string
  openingSlots: string[]
  value: string
  onChange: (value: string) => void
}> = ({ branchId, date, openingSlots, value, onChange }) => {
  const { availableSlots, loading } = useOrderSlotAvailability({ branchId, date, openingSlots })
  useEffect(() => {
    if (loading) return
    const first = availableSlots[0] ?? ''
    if (value !== first && !(value && availableSlots.includes(value))) onChange(first)
  }, [availableSlots, loading, onChange, value])
  if (!date || loading || availableSlots.length > 0) return null
  return <p className="sf-type-1 leading-4 text-black/55">We cannot ship on this date. Please pick another day.</p>
}

const formatRupiah = (value: number) => `Rp${value.toLocaleString('id-ID')}`

export const DetailsStep: FC<CartDrawerViewModel> = ({
  customerName,
  whatsappNumber,
  email,
  birthday,
  showBirthdayField,
  branch,
  activeBranches,
  availableTimeSlots,
  isDateUnavailable,
  fulfillment,
  expedition,
  expeditionAvailable,
  expeditionDraft,
  updateExpeditionDraft,
  shippingZones,
  expeditionQuote,
  expeditionQuoteError,
  expeditionQuoteLoading,
  deliveryDate,
  deliveryTime,
  fixedSchedule,
  deliveryAddress,
  deliveryDetails,
  selectedBranch,
  deliveryTariffEnabled,
  deliveryFee,
  orderNote,
  greetingMessage,
  greetingCardName,
  matchedCustomer,
  matchedCustomerSegment,
  detailsError,
  setCustomerName,
  setWhatsappNumber,
  setEmail,
  setBirthday,
  setShowBirthdayField,
  setBranch,
  handleFulfillmentChange,
  setDeliveryDate,
  setDeliveryTime,
  setDeliveryAddress,
  updateDeliveryDetails,
  setOrderNote,
  setGreetingMessage,
  setGreetingCardName,
  setStep,
  handleContinueFromDetails,
}) => {
  const addressList = useWilayahZone(expedition ? expeditionDraft.zoneId : '')
  const [manualAddress, setManualAddress] = useState(false)
  const selectedRegency = findRegency(addressList.data, expeditionDraft.city)
  const selectedDistrict = findDistrict(selectedRegency, expeditionDraft.district)
  return (
  <>
    <div className="storefront-checkout-form storefront-checkout-scroll flex-1 space-y-10 overflow-y-auto px-[18px] pb-10 pt-5 sm:px-7 sm:pt-6 lg:px-8">
      <CheckoutSection title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="checkoutCustomerName" label="Name" required>
            <input
              id="checkoutCustomerName"
              name="name"
              autoComplete="name"
              enterKeyHint="next"
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              placeholder="Full name"
              className={fieldClass}
            />
          </Field>
          <Field id="checkoutWhatsapp" label="WhatsApp" required>
            <input
              id="checkoutWhatsapp"
              name="tel"
              autoComplete="tel"
              enterKeyHint="next"
              value={whatsappNumber}
              onChange={(event) => setWhatsappNumber(event.target.value)}
              placeholder="08xx-xxxx-xxxx"
              inputMode="tel"
              className={fieldClass}
            />
          </Field>
        </div>

        <Field id="checkoutEmail" label="Email">
          <input
            id="checkoutEmail"
            name="email"
            type="email"
            autoComplete="email"
            enterKeyHint="next"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            className={fieldClass}
          />
        </Field>

        {whatsappNumber.trim().length > 0 && matchedCustomer && (
          <div className="flex items-center gap-2.5 rounded-[var(--sf-radius-field)] bg-[#00813f]/[0.065] px-3.5 py-3 sf-type-2 text-[#006f36]">
            <PackageCheck className="size-4 shrink-0" strokeWidth={1.45} fill="currentColor" />
            <p className="min-w-0 truncate">
              <span className="font-medium">{matchedCustomer.name}</span>
              <span className="ml-1.5 text-[#006f36]/65">
                {matchedCustomerSegment === 'vip' ? 'VIP' : 'Returning customer'}
              </span>
            </p>
          </div>
        )}

        {!showBirthdayField ? (
          <button
            type="button"
            onClick={() => setShowBirthdayField(true)}
            className="text-left sf-type-2 font-medium text-[#00813f]"
          >
            Add date of birth
          </button>
        ) : (
          <Field label="Date of birth">
            <DatePickerField value={birthday} onChange={setBirthday} className={pickerClass} />
          </Field>
        )}
      </CheckoutSection>

      <CheckoutSection title="Fulfillment">
        <div className="flex flex-wrap items-center gap-3">
          {([
            {
              id: 'delivery' as const,
              // Our own couriers serve Bandar Lampung only.
              label: 'Delivery (Bandar Lampung)',
              Icon: DeliveryFillIcon,
              shapeClass: '[clip-path:polygon(2%_4%,98%_1%,96%_98%,1%_96%)]',
            },
            {
              id: 'pickup' as const,
              label: 'Pickup',
              Icon: PickupFillIcon,
              shapeClass: '[clip-path:polygon(4%_2%,99%_6%,97%_100%,1%_94%)]',
            },
            ...(expeditionAvailable
              ? [{
                  id: 'expedition' as const,
                  label: 'Ship across Indonesia',
                  Icon: DeliveryFillIcon,
                  shapeClass: '[clip-path:polygon(1%_3%,97%_1%,99%_97%,3%_99%)]',
                }]
              : []),
          ]).map(({ id, label, Icon, shapeClass }) => {
            const active = id === 'expedition' ? expedition : !expedition && fulfillment === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleFulfillmentChange(id)}
                aria-pressed={active}
                className={`inline-flex min-h-[3.35rem] items-center justify-center gap-2.5 px-5 sf-type-3 font-medium leading-none transition ${shapeClass} ${
                  active
                    ? 'bg-[#00813f] text-white'
                    : 'bg-[#f0e6dd] text-black/72 hover:bg-[#eadfd4]'
                }`}
              >
                <Icon className="size-[1.15rem]" />
                {label}
              </button>
            )
          })}
        </div>

        {expedition ? (
          <p className="rounded-[var(--sf-radius-field)] bg-[#f0e6dd] px-3.5 py-3 sf-type-2">
            Sent from Fleurstales Kedamaian, Bandar Lampung, by JNE or J&amp;T.
          </p>
        ) : (
        <Field label="Branch" required>
          <select
            value={branch}
            onChange={(event) => setBranch(event.target.value)}
            className={`${fieldClass} sf-branch-select`}
          >
            <option value="">Select branch</option>
            {activeBranches.map((option) => (
              <option key={option.id} value={option.id}>{option.name}</option>
            ))}
          </select>
        </Field>
        )}

      </CheckoutSection>

      {fulfillment === 'delivery' && (
        <CheckoutSection title="Recipient">
          <label className="flex min-h-12 items-center gap-3 sf-type-2">
            <input
              type="checkbox"
              checked={deliveryDetails.sendToOther}
              onChange={(event) => updateDeliveryDetails({ sendToOther: event.target.checked })}
              className="size-[1.375rem] accent-[#00813f]"
            />
            Send to someone else
          </label>
          {deliveryDetails.sendToOther ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="checkoutRecipientName" label="Recipient name" required>
                <input
                  id="checkoutRecipientName"
                  value={deliveryDetails.recipientName}
                  onChange={(event) => updateDeliveryDetails({ recipientName: event.target.value })}
                  placeholder="Who receives the flowers"
                  className={fieldClass}
                />
              </Field>
              <Field id="checkoutRecipientPhone" label="Recipient WhatsApp" required>
                <input
                  id="checkoutRecipientPhone"
                  value={deliveryDetails.recipientPhone}
                  onChange={(event) => updateDeliveryDetails({ recipientPhone: event.target.value })}
                  placeholder="08xx-xxxx-xxxx"
                  inputMode="tel"
                  className={fieldClass}
                />
              </Field>
              <p className="sf-type-1 text-black/55 sm:col-span-2">
                The courier calls this number on arrival. A surprise? Say so in the landmark.
              </p>
            </div>
          ) : (
            <p className="rounded-[var(--sf-radius-field)] bg-[#f0e6dd] px-3.5 py-3 sf-type-2">
              {customerName.trim() || 'You'}{whatsappNumber.trim() ? ` · ${whatsappNumber.trim()}` : ''}
            </p>
          )}
        </CheckoutSection>
      )}

      {expedition && (
        <CheckoutSection title="Shipping address">
          <Field id="checkoutShippingZone" label="Destination region" required>
            <select
              id="checkoutShippingZone"
              value={expeditionDraft.zoneId}
              onChange={(event) => updateExpeditionDraft({ zoneId: event.target.value, city: '', district: '', village: '', postalCode: '' })}
              className={`${fieldClass} sf-branch-select`}
            >
              <option value="">Choose region</option>
              {shippingZones.map((zone) => (
                <option key={zone.id} value={zone.id}>{zone.name}</option>
              ))}
            </select>
          </Field>
          <p className="sf-type-1 -mt-2 leading-4 text-black/55">In Bandar Lampung city? Choose Delivery: our own courier is faster.</p>
          {!manualAddress && !addressList.failed ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="checkoutShippingCity" label="City / regency" required>
                <select
                  id="checkoutShippingCity"
                  value={selectedRegency ? expeditionDraft.city : ''}
                  disabled={!addressList.data}
                  onChange={(event) => updateExpeditionDraft({ city: event.target.value, district: '', village: '', postalCode: '' })}
                  className={`${fieldClass} sf-branch-select`}
                >
                  <option value="">{expeditionDraft.zoneId && !addressList.data ? 'Loading the area list…' : 'Choose city / regency'}</option>
                  {(addressList.data?.regencies ?? []).map((regency) => (
                    <option key={regency.name} value={regency.name}>{regency.name}</option>
                  ))}
                </select>
              </Field>
              <Field id="checkoutShippingDistrict" label="District" required>
                <select
                  id="checkoutShippingDistrict"
                  value={selectedDistrict ? expeditionDraft.district : ''}
                  disabled={!selectedRegency}
                  onChange={(event) => updateExpeditionDraft({ district: event.target.value, village: '', postalCode: '' })}
                  className={`${fieldClass} sf-branch-select`}
                >
                  <option value="">Choose district</option>
                  {selectedRegency?.districts.map((district) => (
                    <option key={district.name} value={district.name}>{district.name}</option>
                  ))}
                </select>
              </Field>
              <Field id="checkoutShippingVillage" label="Village" required>
                <select
                  id="checkoutShippingVillage"
                  value={selectedDistrict?.villages.some(([name]) => name === expeditionDraft.village) ? expeditionDraft.village : ''}
                  disabled={!selectedDistrict}
                  onChange={(event) => updateExpeditionDraft({
                    village: event.target.value,
                    postalCode: postalCodeFor(selectedDistrict, event.target.value) || expeditionDraft.postalCode,
                  })}
                  className={`${fieldClass} sf-branch-select`}
                >
                  <option value="">Choose village</option>
                  {selectedDistrict?.villages.map(([name]) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </Field>
              <Field id="checkoutShippingPostal" label="Postal code" required>
                <input
                  id="checkoutShippingPostal"
                  autoComplete="postal-code"
                  inputMode="numeric"
                  maxLength={5}
                  value={expeditionDraft.postalCode}
                  onChange={(event) => updateExpeditionDraft({ postalCode: event.target.value.replace(/\D/g, '') })}
                  placeholder="5 digits"
                  className={fieldClass}
                />
              </Field>
              <button
                type="button"
                onClick={() => setManualAddress(true)}
                className="sf-type-1 -mt-2 justify-self-start text-left text-black/55 underline underline-offset-2 sm:col-span-2"
              >
                Can't find your area? Type it in
              </button>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="checkoutShippingCity" label="City / regency" required>
                  <input
                    id="checkoutShippingCity"
                    autoComplete="address-level2"
                    value={expeditionDraft.city}
                    onChange={(event) => updateExpeditionDraft({ city: event.target.value })}
                    placeholder="e.g. Kota Bekasi"
                    className={fieldClass}
                  />
                </Field>
                <Field id="checkoutShippingDistrict" label="District" required>
                  <input
                    id="checkoutShippingDistrict"
                    autoComplete="address-level3"
                    value={expeditionDraft.district}
                    onChange={(event) => updateExpeditionDraft({ district: event.target.value })}
                    placeholder="e.g. Bekasi Selatan"
                    className={fieldClass}
                  />
                </Field>
                <Field id="checkoutShippingVillage" label="Village">
                  <input
                    id="checkoutShippingVillage"
                    value={expeditionDraft.village}
                    onChange={(event) => updateExpeditionDraft({ village: event.target.value })}
                    placeholder="e.g. Margajaya"
                    className={fieldClass}
                  />
                </Field>
                <Field id="checkoutShippingPostal" label="Postal code" required>
                  <input
                    id="checkoutShippingPostal"
                    autoComplete="postal-code"
                    inputMode="numeric"
                    maxLength={5}
                    value={expeditionDraft.postalCode}
                    onChange={(event) => updateExpeditionDraft({ postalCode: event.target.value.replace(/\D/g, '') })}
                    placeholder="5 digits"
                    className={fieldClass}
                  />
                </Field>
              </div>
            </>
          )}
          <Field id="checkoutDeliveryAddress" label="Street address" required>
            <textarea
              id="checkoutDeliveryAddress"
              name="street-address"
              autoComplete="street-address"
              value={deliveryAddress}
              onChange={(event) => setDeliveryAddress(event.target.value)}
              placeholder="Street, house number, RT/RW"
              className={textareaClass}
            />
          </Field>
          {expeditionDraft.zoneId && (
            <Field label="Courier" required>
              {expeditionQuoteLoading ? (
                <p className="sf-type-2 text-black/55">Calculating the shipping fee…</p>
              ) : expeditionQuote && expeditionQuote.options.length > 0 ? (
                <div className="space-y-2">
                  {expeditionQuote.options.map((option) => (
                    <label key={option.courier} className="flex min-h-12 items-center gap-3 rounded-[var(--sf-radius-field)] bg-[#f0e6dd] px-3.5 py-3 sf-type-2">
                      <input
                        type="radio"
                        name="checkoutCourier"
                        checked={expeditionDraft.courier === option.courier}
                        onChange={() => updateExpeditionDraft({ courier: option.courier })}
                        className="size-[1.2rem] accent-[#00813f]"
                      />
                      <span className="flex-1 font-medium">{option.label}</span>
                      <span className="text-black/55">{option.etd}</span>
                      <span className="font-medium">{formatRupiah(option.feeIdr)}</span>
                    </label>
                  ))}
                  <p className="sf-type-1 text-black/55">
                    <span>Charged weight</span> {expeditionQuote.chargeableKg} kg
                  </p>
                </div>
              ) : null}
              {expeditionQuoteError && <p className="sf-type-1 leading-4 text-red-700">{expeditionQuoteError}</p>}
            </Field>
          )}
        </CheckoutSection>
      )}

      {fulfillment === 'delivery' && !expedition && (
        <CheckoutSection title="Delivery address">
          <Field id="checkoutDeliveryAddress" label="Full address" required>
            <textarea
              id="checkoutDeliveryAddress"
              name="street-address"
              autoComplete="street-address"
              enterKeyHint="next"
              value={deliveryAddress}
              onChange={(event) => setDeliveryAddress(event.target.value)}
              placeholder="Street, number, area, city"
              className={textareaClass}
            />
          </Field>
          <Field label="Pin on the map" required>
            <DeliveryPinPicker
              value={deliveryDetails.pin}
              onChange={(pin) => updateDeliveryDetails({ pin })}
              center={selectedBranch?.location}
              onAddressPicked={(address) => { if (!deliveryAddress.trim()) setDeliveryAddress(address) }}
            />
          </Field>
          {deliveryTariffEnabled && (
            <Field label="Delivery vehicle">
              <DeliveryVehicleChoice deliveryFee={deliveryFee} selectedBranch={selectedBranch} deliveryDetails={deliveryDetails} />
            </Field>
          )}
          <Field id="checkoutLandmark" label="Landmark & house detail" required>
            <textarea
              id="checkoutLandmark"
              value={deliveryDetails.landmark}
              maxLength={LANDMARK_MAX_LENGTH}
              onChange={(event) => updateDeliveryDetails({ landmark: event.target.value })}
              placeholder="Black gate, opposite the mosque, leave with security"
              className={textareaClass}
            />
          </Field>
        </CheckoutSection>
      )}

      {expedition ? (
        <CheckoutSection title="Ship date">
          <Field label="Ship date" required>
            <DatePickerField
              value={deliveryDate}
              onChange={setDeliveryDate}
              placeholder="Pick date"
              disabledDates={isDateUnavailable}
              className={pickerClass}
            />
            <ExpeditionShipTime
              branchId={branch}
              date={deliveryDate}
              openingSlots={availableTimeSlots}
              value={deliveryTime}
              onChange={setDeliveryTime}
            />
          </Field>
          <p className="sf-type-1 text-black/55">
            We hand the parcel to the courier on this date. Arrival follows the courier estimate.
          </p>
        </CheckoutSection>
      ) : fixedSchedule ? (
      <CheckoutSection title={fulfillment === 'delivery' ? 'Delivery schedule' : 'Pickup schedule'}>
        <p className="rounded-[var(--sf-radius-field)] bg-[#f0e6dd] px-3.5 py-3 sf-type-2">
          {fixedSchedule.customerNote}
        </p>
      </CheckoutSection>
      ) : (
      <CheckoutSection title={fulfillment === 'delivery' ? 'Delivery schedule' : 'Pickup schedule'}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={fulfillment === 'delivery' ? 'Delivery date' : 'Pickup date'} required>
            <DatePickerField
              value={deliveryDate}
              onChange={setDeliveryDate}
              placeholder="Pick date"
              disabledDates={isDateUnavailable}
              className={pickerClass}
            />
          </Field>
          <Field label={fulfillment === 'delivery' ? 'Delivery time' : 'Pickup time'} required>
            <AvailableTimeSelectField
              branchId={branch}
              date={deliveryDate}
              openingSlots={availableTimeSlots}
              value={deliveryTime}
              onChange={setDeliveryTime}
            />
          </Field>
        </div>
      </CheckoutSection>
      )}

      <CheckoutSection title="Greeting card">
        <Field label="Message">
          <textarea
            id="checkoutGreetingMessage"
            value={greetingMessage}
            onChange={(event) => setGreetingMessage(event.target.value)}
            placeholder="Write your card message"
            className={textareaClass}
            aria-label="Card message"
          />
        </Field>
        <Field label="From">
          <input
            id="checkoutGreetingCardName"
            value={greetingCardName}
            onChange={(event) => setGreetingCardName(event.target.value)}
            placeholder="Name on the card"
            className={fieldClass}
            aria-label="Name on greeting card"
          />
        </Field>
      </CheckoutSection>

      <CheckoutSection title="Order note">
        <Field label="Note or special request">
          <textarea
            id="checkoutOrderNote"
            value={orderNote}
            onChange={(event) => setOrderNote(event.target.value)}
            placeholder="Note or special request for this order"
            className={textareaClass}
            aria-label="Order note"
          />
        </Field>
      </CheckoutSection>

      {detailsError && (
        <div role="alert" className="rounded-[var(--sf-radius-field)] border border-red-500/20 bg-red-500/[0.06] px-4 py-3 sf-type-2 leading-5 text-red-700">
          {detailsError}
        </div>
      )}
    </div>

    <footer className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] gap-2.5 border-t border-black/12 bg-[var(--sf-cream)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7 sm:pb-5 lg:px-8">
      <button
        type="button"
        onClick={() => setStep('cart')}
        className="sf-secondary-action px-5"
      >
        Back
      </button>
      <button
        type="button"
        onClick={handleContinueFromDetails}
        className="sf-primary-action tap-scale px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00813f]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sf-cream)]"
      >
        Review order
      </button>
    </footer>
  </>
  )
}
