const urlSearchParams = new URLSearchParams(window.location.search);
const params = Object.fromEntries(urlSearchParams.entries());

$(document).ready(() => {
    if (!params.ip) return document.body.innerHTML = `<span style="color:white">Error no ip entered!</span>`

    $.get(`/api/ipinfo/${params.ip}`, (result) => {
        if (result.status != 200) return document.body.innerHTML = `<span style="color:white">${result.error}</span>`;

        document.title = `IP info (${params.ip})`;

        $("#title").html(`IP-Whois for: <span style="color:white"><b>${params.ip}</b></span>`);

        var info = result.info;
        $("#org").val(info.org);
        $("#country").val(info.country);
        $("#reg").val(info.region);
        $("#postc").val(`${info.postal} ${info.city}`);

        var coords = info.loc.split(",");
        $("#lat").val(coords[0]);
        $("#lon").val(coords[1]);

        $(document.body).append(`<a class="btn btn-success" target="_blank" href="https://www.google.com/maps/search/?api=1&query=${coords[0]},${coords[1]}">Show on Google Maps</a>`)

        $.get("/api/rank", (data) => {
            $("*:not(h1 *, a, input)").css("color", data.color);

            if (!["superadmin", "admin"].includes(data.rank)) location.href = "/";
        })
    });
});